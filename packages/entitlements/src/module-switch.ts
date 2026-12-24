import { desc, eq } from "drizzle-orm"
import {
  organizationModules,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { SUBSCRIPTION_LIVE_STATUSES } from "@avuny/contracts/entitlement"
import {
  PRODUCT_MODULES,
  PRODUCT_MODULE_KEYS,
  type ProductModuleKey,
} from "@avuny/contracts/modules"
import type { ModuleState } from "@avuny/contracts/entitlement"
import { getEntitlementSnapshot, recomputeEntitlements } from "./recompute.js"

/**
 * Organization module switch (SPEC 2.1, R2). The plan decides what a module is entitled to; this
 * row decides whether it is on. Enabling needs the plan to include the module and every dependency
 * enabled; disabling is refused while another enabled module depends on it, because the resolver
 * would otherwise leave that dependent `blocked_by_dependency`. The switch and the recomputed
 * snapshot commit together (R5).
 *
 * There is deliberately no data-loss check here: switching a module off hides screens, it deletes
 * nothing, and a blocker list without a product decision would either block every real switch or
 * none (issue #958).
 */

/** One reason a module cannot be switched off yet, phrased for the owner who asked. */
export interface ModuleInUseBlocker {
  /** A stable code the client can branch on, e.g. `OPEN_PERIOD` or `DRAFT_DOCUMENTS`. */
  code: string
  /** The sentence the switch-off screen shows beside the module. */
  message: string
}

/**
 * Facts the module that owns a module key supplies before it may be switched off (issue #979).
 *
 * The switch itself deletes nothing, so this is not a safety net: it is the place a module says the
 * organization is still using it. Each module registers its own facts in the PR that adds them,
 * because what counts as "in use" is a product rule per module rather than one rule for all of
 * them, the way `FeatureFactsProvider` already works for features.
 */
export interface ModuleFactsProvider {
  facts(tx: DB | Tx, orgId: string, key: ProductModuleKey): Promise<ModuleInUseBlocker[]>
}

export type ModuleSwitchResult =
  | { ok: true; changed: boolean }
  | { ok: false; code: "MODULE_IN_USE"; blockers: ModuleInUseBlocker[] }
  | { ok: false; code: "MODULE_NOT_SWITCHABLE" }
  | { ok: false; code: "MODULE_NOT_IN_PLAN" }
  | {
      ok: false
      code: "MODULE_BLOCKED_BY_DEPENDENCY" | "MODULE_HAS_ENABLED_DEPENDENT"
      module: ProductModuleKey
    }

const isProductModuleKey = (key: string): key is ProductModuleKey =>
  (PRODUCT_MODULE_KEYS as readonly string[]).includes(key)

export async function setOrganizationModuleSwitch(
  tx: DB | Tx,
  provider: ModuleFactsProvider,
  input: {
    orgId: string
    /** Either `hr_attendance` or the stored `module.hr_attendance`. */
    moduleKey: string
    enabled: boolean
    actorId?: string | null
  }
): Promise<ModuleSwitchResult> {
  const key = input.moduleKey.startsWith("module.")
    ? input.moduleKey.slice("module.".length)
    : input.moduleKey
  if (!isProductModuleKey(key)) throw new Error(`Not a module key: ${input.moduleKey}`)

  const spec = PRODUCT_MODULES[key]
  if (!spec.switchable) return { ok: false, code: "MODULE_NOT_SWITCHABLE" }

  const snapshot = await getEntitlementSnapshot(tx, input.orgId)
  const current = snapshot.modules?.[key]

  if (input.enabled) {
    if (current?.entitled !== true) return { ok: false, code: "MODULE_NOT_IN_PLAN" }
    if (current.state === "enabled") return { ok: true, changed: false }
    for (const dependency of spec.dependsOn) {
      if (snapshot.modules?.[dependency]?.state !== "enabled")
        return {
          ok: false,
          code: "MODULE_BLOCKED_BY_DEPENDENCY",
          module: dependency,
        }
    }
  } else {
    if (current?.state === "off") return { ok: true, changed: false }
    for (const other of PRODUCT_MODULE_KEYS) {
      if (other === key) continue
      if (!PRODUCT_MODULES[other].dependsOn.includes(key)) continue
      if (snapshot.modules?.[other]?.state === "enabled")
        return {
          ok: false,
          code: "MODULE_HAS_ENABLED_DEPENDENT",
          module: other,
        }
    }
    // Nothing enabled depends on it, so the only thing left that can refuse is the module itself.
    const blockers = await provider.facts(tx, input.orgId, key)
    if (blockers.length > 0) return { ok: false, code: "MODULE_IN_USE", blockers }
  }

  await tx
    .insert(organizationModules)
    .values({
      orgId: input.orgId,
      moduleKey: `module.${key}`,
      enabled: input.enabled,
      changedBy: input.actorId ?? null,
    })
    .onConflictDoUpdate({
      target: [organizationModules.orgId, organizationModules.moduleKey],
      set: {
        enabled: input.enabled,
        changedBy: input.actorId ?? null,
        changedAt: new Date(),
      },
    })
  await recomputeEntitlements(tx, input.orgId, {
    cause: `module_switch:${key}:${input.enabled ? "on" : "off"}`,
    actorId: input.actorId ?? null,
  })
  return { ok: true, changed: true }
}

/** Every module with its resolved state, for the settings screen. */
export async function listOrganizationModules(
  tx: DB | Tx,
  orgId: string
): Promise<
  {
    key: ProductModuleKey
    state: ModuleState
    entitled: boolean
    switchedOn: boolean
    switchable: boolean
    dependsOn: readonly ProductModuleKey[]
  }[]
> {
  const snapshot = await getEntitlementSnapshot(tx, orgId)
  return PRODUCT_MODULE_KEYS.map((key) => {
    const spec = PRODUCT_MODULES[key]
    const entry = snapshot.modules?.[key]
    return {
      key,
      state: (entry?.state ?? "locked") as ModuleState,
      entitled: entry?.entitled ?? false,
      switchedOn: entry?.switchedOn ?? false,
      switchable: spec.switchable,
      dependsOn: spec.dependsOn,
    }
  })
}

/** Which ending locked the plan's modules, or `null` while a subscription is live (#1995). */
export type OrganizationPlanEnded = "trial" | "plan" | null

/**
 * The ended state the modules screen explains, from the organization's subscriptions newest first.
 * The rule is the billing overview's (#1922): a live subscription always wins, so a genuinely free
 * organization (live `created` row) and a renewed one both read `null`; otherwise the newest dead
 * row decides, and `trialLapsedAt` separates a lapsed trial from an ended paid plan. Pure, so the
 * screen and the shell banner cannot disagree about what "ended" means.
 */
export function planEndedFromSubscriptions(
  rows: readonly { status: string; trialLapsedAt: Date | null }[]
): OrganizationPlanEnded {
  if (
    rows.some((r) =>
      (SUBSCRIPTION_LIVE_STATUSES as readonly string[]).includes(r.status)
    )
  )
    return null
  const dead = rows.find(
    (r) => r.status === "canceled" || r.status === "expired"
  )
  if (!dead) return null
  return dead.trialLapsedAt ? "trial" : "plan"
}

/** {@link planEndedFromSubscriptions} over the stored rows, newest first. */
export async function organizationPlanEnded(
  tx: DB | Tx,
  orgId: string
): Promise<OrganizationPlanEnded> {
  const rows = await tx
    .select({
      status: subscriptions.status,
      trialLapsedAt: subscriptions.trialLapsedAt,
    })
    .from(subscriptions)
    .where(eq(subscriptions.orgId, orgId))
    .orderBy(desc(subscriptions.createdAt))
  return planEndedFromSubscriptions(rows)
}
