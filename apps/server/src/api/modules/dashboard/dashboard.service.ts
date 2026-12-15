import { fail, ok, type Result } from "@avuny/utils"
import {
  DashboardErrorCode,
  DASHBOARD_WIDGETS,
  RoleErrorCode,
  type DashboardLayout,
  type DashboardWidgetQuery,
  type DashboardWidgetResponse,
  type DashboardWidgetSpec,
} from "@avuny/contracts"
import type {
  ModuleState,
  PermissionKey,
  ProductModuleKey,
} from "@avuny/contracts"
import {
  previousPeriod,
  resolvePeriod,
  validateRange,
  type Period,
  type ValidRange,
} from "./dashboard.range.js"
import { businessToday } from "@avuny/contracts"

// ---------- Ports ----------

export interface DashboardPermissionChecker {
  /** Collection level check: no resource id, so a record scoped statement never satisfies it. */
  check(
    subject: { userId: string },
    key: PermissionKey,
    ctx: { orgId: string }
  ): Promise<boolean>
}

export interface DashboardRepository {
  /** True for an active owner or managed member. Portal users, ex members and strangers: false. */
  isOrgMember(orgId: string, userId: string): Promise<boolean>
  /** Product module states from the entitlement snapshot. */
  getModuleStates(
    orgId: string
  ): Promise<Partial<Record<ProductModuleKey, ModuleState>>>
  /** The currency and time zone the organization keeps its books in. */
  getOrgSettings(
    orgId: string
  ): Promise<{ currency: string; timezone: string } | null>
}

export interface WidgetContext {
  orgId: string
  userId: string
  range: ValidRange
  /** The range as whole inclusive days in the organization time zone. */
  period: Period
  /** The period of equal length before `period`, or null when compare is off. */
  previous: Period | null
  /** The organization date today, and the books' currency. */
  today: string
  currency: string
  compare: boolean
  /** The permission keys of this widget's access list the caller holds (all of them for mode "all"). */
  granted: readonly PermissionKey[]
  /**
   * Module states from the entitlement snapshot, for widgets that mix modules (W11, W14). A part
   * whose module is not listed as enabled is left out, so a missing map hides every part.
   */
  modules?: Partial<Record<ProductModuleKey, ModuleState>>
}

/**
 * A widget handler returns only its own `data`. The service adds id
 * and scope, so no response lacks them. A handler whose answer is
 * scope-narrowed (HR reports, #476 D-REP-13) may carry the reserved
 * `scope: "partial"` key in its record: the service strips it from
 * `data` and puts it on the envelope, so partial data never reads
 * as a whole-organization total and the widget `data` shape stays
 * exactly what the card schema fixes.
 */
export type WidgetHandler = (
  ctx: WidgetContext
) => Promise<
  Result<Record<string, unknown> & { scope?: "organization" | "partial" }, string>
>

export type DashboardError =
  | typeof RoleErrorCode.ROLE_PERMISSION_DENIED
  | typeof DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND
  | typeof DashboardErrorCode.DASHBOARD_MODULE_NOT_ENABLED
  | typeof DashboardErrorCode.DASHBOARD_INVALID_RANGE

export interface DashboardServiceDeps {
  repository: DashboardRepository
  checker: DashboardPermissionChecker
  /** Widgets that have a handler. A widget in the registry without one is not listed and answers 404. */
  handlers: Partial<Record<string, WidgetHandler>>
  registry?: readonly DashboardWidgetSpec[]
  now?: () => Date
}

const denied = () =>
  fail({
    error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    msg: "You do not have permission to perform this action",
  })

export function createDashboardService({
  repository,
  checker,
  handlers,
  registry = DASHBOARD_WIDGETS,
  now = () => new Date(),
}: DashboardServiceDeps) {
  /** Which keys of the widget's access list the caller holds, or null when the widget is not allowed. */
  type KeyCheck = (key: PermissionKey) => Promise<boolean>

  /**
   * One request's checks. A key asked for twice in the same request is checked once and the answer is
   * reused. The memo lives only for this call (never across requests), so a role change is seen by the
   * next request. The answer for every key is exactly what the checker returns.
   */
  function memoCheck(userId: string, orgId: string): KeyCheck {
    const seen = new Map<PermissionKey, Promise<boolean>>()
    return (key) => {
      let r = seen.get(key)
      if (!r) {
        r = checker.check({ userId }, key, { orgId })
        seen.set(key, r)
      }
      return r
    }
  }

  async function grantedKeys(
    userId: string,
    orgId: string,
    widget: DashboardWidgetSpec,
    check: KeyCheck = (key) => checker.check({ userId }, key, { orgId })
  ): Promise<PermissionKey[] | null> {
    // Independent checks run together; the result keeps the access list order.
    const answers = await Promise.all(widget.access.keys.map((key) => check(key)))
    const granted: PermissionKey[] = widget.access.keys.filter((_, i) => answers[i])
    const needed =
      widget.access.mode === "all"
        ? granted.length === widget.access.keys.length
        : granted.length > 0
    if (!needed) return null
    // Optional keys never decide access, they only tell the handler what else the caller may see.
    const extra = widget.access.extra ?? []
    const extraAnswers = await Promise.all(extra.map((key) => check(key)))
    extra.forEach((key, i) => {
      if (extraAnswers[i]) granted.push(key)
    })
    return granted
  }

  async function getLayout(
    userId: string,
    orgId: string
  ): Promise<
    Result<DashboardLayout, typeof RoleErrorCode.ROLE_PERMISSION_DENIED>
  > {
    if (!(await repository.isOrgMember(orgId, userId))) return denied()
    const states = await repository.getModuleStates(orgId)
    const check = memoCheck(userId, orgId)
    // A widget is listed only when its own product AND every source
    // module it reads from (`requires`, HR reports D-REP-13) are
    // enabled: a source-off widget is omitted, never a perpetual
    // error card on a default dashboard.
    const candidates = registry.filter(
      (w) =>
        handlers[w.id] &&
        states[w.product] === "enabled" &&
        (w.requires ?? []).every((m) => states[m] === "enabled")
    )
    const allowed = await Promise.all(candidates.map((w) => grantedKeys(userId, orgId, w, check)))
    const widgets: DashboardLayout["widgets"] = candidates
      .filter((_, i) => allowed[i])
      .map((w) => ({ id: w.id, size: w.size }))
    return ok({ data: { widgets } })
  }

  async function getWidget(
    userId: string,
    orgId: string,
    widgetId: string,
    query: DashboardWidgetQuery
  ): Promise<Result<DashboardWidgetResponse, DashboardError>> {
    // 1. Membership first: a stranger learns nothing, not even which ids exist.
    if (!(await repository.isOrgMember(orgId, userId))) return denied()

    const widget = registry.find((w) => w.id === widgetId)
    const handler = widget ? handlers[widget.id] : undefined
    if (!widget || !handler) {
      return fail({
        error: DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND,
        msg: "Dashboard widget not found",
      })
    }

    // 2. Permission, checked again here: never trust that the id came from /layout.
    const granted = await grantedKeys(userId, orgId, widget)
    if (!granted) return denied()

    // 3. Entitlement. The module's own API may still answer (route gating is not built yet).
    const states = await repository.getModuleStates(orgId)
    if (
      states[widget.product] !== "enabled" ||
      (widget.requires ?? []).some((m) => states[m] !== "enabled")
    ) {
      return fail({
        error: DashboardErrorCode.DASHBOARD_MODULE_NOT_ENABLED,
        msg: "This dashboard widget needs a module that is not enabled",
      })
    }

    const range = validateRange(query)
    if (!range) {
      return fail({
        error: DashboardErrorCode.DASHBOARD_INVALID_RANGE,
        msg: "The date range is not valid",
      })
    }

    const settings = await repository.getOrgSettings(orgId)
    if (!settings) return denied()
    const today = businessToday(settings.timezone, now())
    const period = resolvePeriod(range, today)
    const result = await handler({
      orgId,
      userId,
      range,
      period,
      previous: query.compare ? previousPeriod(period) : null,
      today,
      currency: settings.currency,
      compare: query.compare,
      granted,
      modules: states,
    })
    if (!result.success) return result as never
    const { scope, ...data } = result.data
    return ok({
      data: {
        id: widget.id,
        scope: scope ?? ("organization" as const),
        data,
      },
    })
  }

  return { getLayout, getWidget }
}

export type DashboardService = ReturnType<typeof createDashboardService>
