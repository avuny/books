import type { ModuleInUseBlocker } from "@avuny/entitlements"
import type { DB, Tx } from "@avuny/db"
import { canDisableTraining } from "./training.can-disable.js"
import { createTrainingSessionRepository } from "./session.repository.js"
import { createEnrollmentRepository } from "./enrollment.repository.js"
import { createCertificationReminderRepository } from "./certification.repository.js"

/**
 * Module facts for hr_training (D-TRN-12, #475): the facts the module
 * supplies before it may be switched off, registered in
 * `organization-module/module-facts.ts` (MODULE_FACTS).
 *
 * The product rule is decided, not invented here: future
 * DRAFT/SCHEDULED sessions, ENROLLED enrollments on future sessions
 * and pending certification reminders block the switch, each as a
 * ModuleInUseBlocker the switch-off screen shows beside the module.
 * Closed/history states never block. Switching off deletes nothing;
 * re-enabling restores the exact prior state.
 *
 * The repositories are built on the transaction the switch runs in
 * (`DB | Tx` is assignable to the repositories' `{ db: DB | Tx }`, so
 * the counts read the same transaction the switch commits). This
 * adapts `canDisableTraining` (blockers as data with `what` /
 * `howMany` / `link`) to the `ModuleInUseBlocker` shape (`code` /
 * `message`) the switch returns to the client.
 *
 * Both halves must land in the build PR: `canDisableTraining` here
 * AND the `hr_training` entry in MODULE_FACTS. Recruitment's
 * `canDisableRecruitment` exists but was never registered — that gap
 * is the precedent for doing both.
 */
export async function trainingModuleFacts(
  tx: DB | Tx,
  orgId: string
): Promise<ModuleInUseBlocker[]> {
  const { blockers } = await canDisableTraining(
    {
      sessions: createTrainingSessionRepository({ db: tx }),
      enrollments: createEnrollmentRepository({ db: tx }),
      reminders: createCertificationReminderRepository({ db: tx }),
    },
    orgId
  )
  return blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.what,
  }))
}
