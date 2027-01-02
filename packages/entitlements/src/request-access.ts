import { desc, eq } from "drizzle-orm"
import type { AccessState } from "@avuny/contracts/entitlement"
import { subscriptions, type DB, type Tx } from "@avuny/db"

import {
  applySubscriptionEvent,
  type SubscriptionState,
} from "./subscription-machine.js"

type Exec = DB | Tx

/**
 * The access state a request must be judged by when the stored snapshot may be older than the
 * subscription row (#2239).
 *
 * `getEntitlementSnapshot` answers from `organization_entitlements`, and only the lifecycle sweep
 * writes that row. So between a trial's `trial_ends_at` and the next sweep - or forever, in a
 * deployment where the worker that runs the sweep is not the one serving requests - the snapshot
 * still says `full` while the subscription has ended, and every write passes the access gate.
 *
 * This function closes that gap at the request boundary and **only ever narrows**:
 *
 * - a stored `restricted` is returned unchanged, so nothing here can widen access;
 * - a stored `suspended` is likewise returned unchanged (#2265): suspension outranks every
 *   subscription state in `deriveAccessState`, so a suspended organization whose trial also
 *   lapsed must keep the suspended refusal, not be narrowed to the lapsed one;
 * - the one case it derives is a lapsed trial, because that is the case whose answer needs no plan
 *   comparison: `deriveAccessState` restricts a dead subscription on `trialLapsedAt` before it ever
 *   reads `overDefaultPlan` (`subscription-machine.ts:263-268`). A canceled or expired subscription
 *   *without* `trialLapsedAt` falls back to the default plan, and answering that needs
 *   `overDefaultPlan`, which the request path cannot compute - so it keeps the stored answer rather
 *   than guess and refuse an organization that is legitimately working inside the fallback plan;
 * - nothing is written: no transition, no recompute, no snapshot update, no cache. The sweep stays
 *   the only writer, and a request cannot move entitlement state.
 *
 * The rule itself is the machine's, not a copy of it: a trial that has ended is applied through
 * `applySubscriptionEvent`, which is the same transition the sweep applies, and the answer is read
 * off the field it sets.
 */
export function deriveRequestAccessState(input: {
  /** The state the stored snapshot carries. */
  stored: AccessState
  /** The organization's newest subscription row, or null when it has none. */
  subscription: SubscriptionState | null
  now: Date
}): AccessState {
  if (input.stored === "restricted") return "restricted"
  if (input.stored === "suspended") return "suspended"
  const sub = input.subscription
  if (!sub) return input.stored

  // `applySubscriptionEvent` applies `trial_ended` to any `trialing` row whatever its date, so the
  // date is checked here first: a trial that has not ended must not be ended by a request.
  const trialDue =
    sub.status === "trialing" &&
    sub.trialEndsAt !== null &&
    sub.trialEndsAt.getTime() <= input.now.getTime()
  if (trialDue) {
    const ended = applySubscriptionEvent(sub, { type: "trial_ended", at: input.now })
    if (ended.ok && !ended.ignored && ended.state.trialLapsedAt) return "restricted"
  }

  // The row a sweep already ended: `status` is `canceled` with `trialLapsedAt` set. An `active`
  // subscription that lapsed once and then paid keeps the field too, which is why the status has to
  // be dead before this decides anything.
  const dead = sub.status === "canceled" || sub.status === "expired"
  if (dead && sub.trialLapsedAt) return "restricted"

  return input.stored
}

/**
 * The organization's newest subscription, whatever its status. Not the "live" row the unique index
 * covers: a lapsed trial is `canceled`, and that is exactly the row the request path needs to see.
 */
export async function loadRequestSubscription(
  tx: Exec,
  orgId: string
): Promise<SubscriptionState | null> {
  const [row] = await tx
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.orgId, orgId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1)
  if (!row) return null
  return {
    status: row.status,
    trialEndsAt: row.trialEndsAt,
    trialLapsedAt: row.trialLapsedAt,
    currentPeriodStart: row.currentPeriodStart,
    currentPeriodEnd: row.currentPeriodEnd,
    cancelAtPeriodEnd: row.cancelAtPeriodEnd,
    canceledAt: row.canceledAt,
    pastDueSince: row.pastDueSince,
    lastEventAt: row.lastEventAt,
  }
}
