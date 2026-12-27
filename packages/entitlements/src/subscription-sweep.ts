import { and, eq, isNotNull, lte } from "drizzle-orm"
import { subscriptions, type DB } from "@avuny/db"
import { recomputeEntitlements } from "./recompute.js"
import {
  transitionSubscription,
  loadLifecyclePolicy,
} from "./subscription-lifecycle.js"
import { graceEndsAt, type SubscriptionState } from "./subscription-machine.js"

export interface SweepResult {
  trialsEnded: number
  periodsEnded: number
  graceExpired: number
  errors: { subscriptionId: string; error: string }[]
}

/**
 * Time-driven lifecycle jobs (S5-04). Provider-agnostic: a cron trigger, an admin button or a test
 * calls it with a clock. Each subscription moves in its own transaction so one failure never blocks
 * the rest, and a repeat run does nothing (idempotent: it only picks rows whose state is still due).
 *  - a trial past `trialEndsAt` ends and the organization becomes read only: the machine's
 *    `trial_ended` case sets `trial_lapsed_at` and the snapshot to `restricted`, so writes are
 *    refused. It does not fall back to the default plan - the read-only state is the owner's
 *    decision of 2026-12-08, recorded in `docs/architecture/APP-TYPES-MODES-PLANS.md` section 5,
 *    where the rule is that writes refuse and reads still work so the organization can see and
 *    export its data. What the code does today is the write half: once the snapshot is
 *    `restricted`, a module the organization had resolves `winding_down`
 *    (`packages/entitlements/src/resolver.ts`), `isModuleEffective` answers not-effective for it,
 *    and the module gate refuses reads as well - #2239's read half, still open;
 *  - a `canceling` subscription past `currentPeriodEnd` ends;
 *  - a `past_due` subscription past its grace window gets its access state stored as `restricted`.
 */
export async function runLifecycleSweep(
  db: DB,
  now: Date = new Date()
): Promise<SweepResult> {
  const out: SweepResult = {
    trialsEnded: 0,
    periodsEnded: 0,
    graceExpired: 0,
    errors: [],
  }
  const guard = async (id: string, fn: () => Promise<void>) => {
    try {
      await fn()
    } catch (e) {
      out.errors.push({
        subscriptionId: id,
        error: e instanceof Error ? e.message : String(e),
      })
    }
  }

  const trials = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "trialing"),
        isNotNull(subscriptions.trialEndsAt),
        lte(subscriptions.trialEndsAt, now)
      )
    )
  for (const t of trials) {
    await guard(t.id, async () => {
      await db.transaction(async (tx) => {
        const r = await transitionSubscription(
          tx,
          t.id,
          { type: "trial_ended", at: now },
          { cause: "sweep_trial_ended" }
        )
        if (r.ok && !r.ignored) out.trialsEnded++
      })
    })
  }

  const ending = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.status, "canceling"),
        isNotNull(subscriptions.currentPeriodEnd),
        lte(subscriptions.currentPeriodEnd, now)
      )
    )
  for (const s of ending) {
    await guard(s.id, async () => {
      await db.transaction(async (tx) => {
        const r = await transitionSubscription(
          tx,
          s.id,
          { type: "period_ended", at: now },
          { cause: "sweep_period_ended" }
        )
        if (r.ok && !r.ignored) out.periodsEnded++
      })
    })
  }

  const policy = await loadLifecyclePolicy(db)
  const pastDue = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.status, "past_due"))
  for (const p of pastDue) {
    const state = {
      status: p.status,
      pastDueSince: p.pastDueSince,
    } as SubscriptionState
    const ends = graceEndsAt(state, policy)
    if (!ends || ends > now) continue
    await guard(p.id, async () => {
      await db.transaction(async (tx) => {
        const r = await recomputeEntitlements(tx, p.orgId, {
          now,
          cause: "sweep_grace_expired",
          accessState: "restricted",
        })
        if (r.changed) out.graceExpired++
      })
    })
  }
  return out
}
