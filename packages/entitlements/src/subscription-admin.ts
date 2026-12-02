import { and, eq, inArray } from "drizzle-orm"
import {
  ENTITLEMENT_KINDS,
  isFiniteOnlyLimit,
  LIMIT_UNLIMITED,
  OVERRIDE_REASON_MAX_LENGTH,
  SUBSCRIPTION_LIVE_STATUSES,
  type EntitlementKind,
} from "@avuny/contracts/entitlement"
import {
  organizationEntitlementOverrides,
  organizations,
  subscriptions,
  type DB,
  type Tx,
} from "@avuny/db"
import { loadKeyInfo } from "./plan-keys.js"
import { recomputeEntitlements } from "./recompute.js"
import { startSubscription, type StartResult } from "./subscription-start.js"
import { transitionSubscription } from "./subscription-lifecycle.js"

type Exec = DB | Tx
const DAY_MS = 86_400_000
/** Most days one extension may add. The platform route uses the same cap. */
export const MAX_EXTEND_DAYS = 90

/**
 * Back office actions (S5-03): assign a plan by hand, extend a trial, grant or remove an override.
 * Provider-agnostic and storage-injected like the rest of the lifecycle. Each call runs in the
 * caller's transaction and bumps the snapshot with the reason recorded (R22). The caller (platform
 * API) writes the platform audit row with the acting admin.
 */

export type AdminAssignResult =
  | StartResult
  | {
      ok: false
      code: "ALREADY_ON_PLAN" | "REASON_INVALID" | "TRANSITION_FAILED"
    }

/** Move an organization to a plan now, with no provider and no trial. Replaces a live subscription. */
export async function assignPlanByAdmin(
  tx: Exec,
  o: { orgId: string; planId: string; reason: string; now?: Date }
): Promise<AdminAssignResult> {
  const now = o.now ?? new Date()
  if (!o.reason.trim() || o.reason.length > OVERRIDE_REASON_MAX_LENGTH)
    return { ok: false, code: "REASON_INVALID" }
  // Take the organization row lock first, the same one startSubscription takes, so two concurrent
  // assigns cannot interleave a cancel with a start (#204 item 2).
  await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(eq(organizations.id, o.orgId))
    .for("update")
  const [liveRow] = await tx
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.orgId, o.orgId),
        inArray(subscriptions.status, [...SUBSCRIPTION_LIVE_STATUSES])
      )
    )
  if (liveRow) {
    if (liveRow.planId === o.planId)
      return { ok: false, code: "ALREADY_ON_PLAN" }
    const cancelled = await transitionSubscription(
      tx,
      liveRow.id,
      { type: "cancel_requested", at: now, immediately: true },
      {
        cause: "admin_assign_plan",
      }
    )
    if (!cancelled.ok) return { ok: false, code: "TRANSITION_FAILED" }
  }
  return startSubscription(tx, {
    orgId: o.orgId,
    planId: o.planId,
    now,
    allowTrial: false,
    reason: o.reason,
  })
}

export type ExtendTrialResult =
  | { ok: true; trialEndsAt: Date }
  | { ok: false; code: "NO_TRIAL" | "DAYS_INVALID" | "REASON_INVALID" }

/** Push a running trial's end date out by whole days. Only a `trialing` subscription qualifies. */
export async function extendTrial(
  tx: Exec,
  o: { orgId: string; days: number; reason: string; now?: Date }
): Promise<ExtendTrialResult> {
  const now = o.now ?? new Date()
  if (!Number.isInteger(o.days) || o.days < 1 || o.days > MAX_EXTEND_DAYS)
    return { ok: false, code: "DAYS_INVALID" }
  if (!o.reason.trim() || o.reason.length > OVERRIDE_REASON_MAX_LENGTH)
    return { ok: false, code: "REASON_INVALID" }
  const [sub] = await tx
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.orgId, o.orgId),
        eq(subscriptions.status, "trialing")
      )
    )
    .for("update")
  if (!sub?.trialEndsAt) return { ok: false, code: "NO_TRIAL" }
  const base = sub.trialEndsAt > now ? sub.trialEndsAt : now
  const trialEndsAt = new Date(base.getTime() + o.days * DAY_MS)
  await tx
    .update(subscriptions)
    .set({ trialEndsAt })
    .where(eq(subscriptions.id, sub.id))
  await recomputeEntitlements(tx, o.orgId, {
    now,
    cause: "admin_extend_trial",
    reason: o.reason,
  })
  return { ok: true, trialEndsAt }
}

export type OverrideResult =
  | { ok: true }
  | {
      ok: false
      code:
        | "ENTITLEMENT_KEY_UNKNOWN"
        | "OVERRIDE_REASON_INVALID"
        | "OVERRIDE_NOT_FOUND"
        | "OVERRIDE_VALUE_INVALID"
        | "OVERRIDE_EXPIRED"
    }

/** Grant or replace one override. Unknown catalog keys are rejected (R6). Needs a reason. */
export async function setOverride(
  tx: Exec,
  o: {
    orgId: string
    key: string
    value: boolean | string | number
    reason: string
    expiresAt?: Date | null
    grantedBy?: string | null
    now?: Date
  }
): Promise<OverrideResult> {
  if (!o.reason.trim() || o.reason.length > OVERRIDE_REASON_MAX_LENGTH) {
    return { ok: false, code: "OVERRIDE_REASON_INVALID" }
  }
  const keys = await loadKeyInfo(tx)
  const kind = o.key.split(".")[0] as EntitlementKind
  if (
    !keys.has(o.key) ||
    !(ENTITLEMENT_KINDS as readonly string[]).includes(kind)
  ) {
    return { ok: false, code: "ENTITLEMENT_KEY_UNKNOWN" }
  }
  const info = keys.get(o.key)!
  const now = o.now ?? new Date()
  const valueOk =
    kind === "module"
      ? typeof o.value === "boolean"
      : kind === "limit"
        ? typeof o.value === "number" &&
          Number.isInteger(o.value) &&
          o.value >= (isFiniteOnlyLimit(o.key) ? 0 : LIMIT_UNLIMITED)
        : info.kind === "enum"
          ? typeof o.value === "string" && info.enumValues.includes(o.value)
          : typeof o.value === "boolean"
  if (!valueOk) return { ok: false, code: "OVERRIDE_VALUE_INVALID" }
  if (o.expiresAt && o.expiresAt.getTime() <= now.getTime())
    return { ok: false, code: "OVERRIDE_EXPIRED" }
  const values = {
    orgId: o.orgId,
    key: o.key,
    kind,
    value: o.value,
    reason: o.reason,
    grantedBy: o.grantedBy ?? null,
    expiresAt: o.expiresAt ?? null,
  }
  await tx
    .insert(organizationEntitlementOverrides)
    .values(values)
    .onConflictDoUpdate({
      target: [
        organizationEntitlementOverrides.orgId,
        organizationEntitlementOverrides.key,
      ],
      set: {
        value: values.value,
        reason: values.reason,
        grantedBy: values.grantedBy,
        expiresAt: values.expiresAt,
      },
    })
  await recomputeEntitlements(tx, o.orgId, {
    now: o.now,
    cause: "admin_override_set",
    reason: o.reason,
  })
  return { ok: true }
}

export async function removeOverride(
  tx: Exec,
  o: { orgId: string; key: string; reason: string; now?: Date }
): Promise<OverrideResult> {
  if (!o.reason.trim() || o.reason.length > OVERRIDE_REASON_MAX_LENGTH)
    return { ok: false, code: "OVERRIDE_REASON_INVALID" }
  const gone = await tx
    .delete(organizationEntitlementOverrides)
    .where(
      and(
        eq(organizationEntitlementOverrides.orgId, o.orgId),
        eq(organizationEntitlementOverrides.key, o.key)
      )
    )
    .returning({ id: organizationEntitlementOverrides.id })
  if (gone.length === 0) return { ok: false, code: "OVERRIDE_NOT_FOUND" }
  await recomputeEntitlements(tx, o.orgId, {
    now: o.now,
    cause: "admin_override_removed",
    reason: o.reason,
  })
  return { ok: true }
}
