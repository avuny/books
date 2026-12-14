import type { ModuleInUseBlocker } from "@avuny/entitlements"
import type { DB, Tx } from "@avuny/db"
import { canDisablePerformance } from "./performance.can-disable.js"
import { createGoalRepository } from "./goal.repository.js"
import { createReviewCycleRepository } from "./review-cycle.repository.js"
import { createFeedbackRequestRepository, createReviewRepository } from "./review.repository.js"

/**
 * Module facts for hr_performance (D-PERF-11, #474): the facts the module
 * supplies before it may be switched off, registered in
 * `organization-module/module-facts.ts` (MODULE_FACTS).
 *
 * The product rule is decided, not invented here: draft goals, open
 * review cycles, non-CLOSED reviews and invited feedback requests
 * block the switch, each as a ModuleInUseBlocker the switch-off screen
 * shows beside the module. CLOSED cycles and CLOSED reviews do NOT
 * block — they are decided, read-only history. Switching off deletes
 * nothing; re-enabling restores the exact prior state.
 *
 * The repositories are built on the transaction the switch runs in
 * (`DB | Tx` is assignable to the repositories' `{ db: DB }` — the db
 * client types PgTransaction as assignable to Database, so the counts
 * read the same transaction the switch commits). This adapts
 * `canDisablePerformance` (blockers as data with `what` / `howMany` /
 * `link`) to the `ModuleInUseBlocker` shape (`code` / `message`) the
 * switch returns to the client.
 *
 * Both halves must land in the build PR: `canDisablePerformance` here
 * AND the `hr_performance` entry in MODULE_FACTS. Recruitment's
 * `canDisableRecruitment` exists but was never registered — that gap
 * is the precedent for doing both.
 */
export async function performanceModuleFacts(
  tx: DB | Tx,
  orgId: string
): Promise<ModuleInUseBlocker[]> {
  const { blockers } = await canDisablePerformance(
    {
      goals: createGoalRepository({ db: tx }),
      cycles: createReviewCycleRepository({ db: tx }),
      reviews: createReviewRepository({ db: tx }),
      feedback: createFeedbackRequestRepository({ db: tx }),
    },
    orgId
  )
  return blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.what,
  }))
}
