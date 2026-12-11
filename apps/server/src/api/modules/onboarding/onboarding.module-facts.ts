import type { ModuleInUseBlocker } from "@avuny/entitlements"
import type { DB, Tx } from "@avuny/db"
import { canDisableOnboarding } from "./onboarding.can-disable.js"
import { createChecklistInstanceRepository } from "./checklist-instance.repository.js"
import { createFinalSettlementRepository } from "./final-settlement.repository.js"

/**
 * Module facts for hr_onboarding (D-ONB-15, #979): the facts the module
 * supplies before it may be switched off, registered in
 * `organization-module/module-facts.ts` (MODULE_FACTS).
 *
 * The product rule is decided, not invented here: open checklist
 * instances (NOT_STARTED / IN_PROGRESS) and draft or reviewed final
 * settlements block the switch, each as a ModuleInUseBlocker the
 * switch-off screen shows beside the module. APPROVED settlements do
 * NOT block — they are decided, only the accounting post is outstanding
 * (D-ONB-2) — and a COMPLETED / CANCELLED instance does not block
 * either. Switching off deletes nothing; re-enabling restores the
 * exact prior state.
 *
 * The repositories are built on the transaction the switch runs in
 * (`DB | Tx` is assignable to the repositories' `{ db: DB }` — the db
 * client types PgTransaction as assignable to Database, so the counts
 * read the same transaction the switch commits). This adapts
 * `canDisableOnboarding` (blockers as data with `what` / `howMany` /
 * `link`) to the `ModuleInUseBlocker` shape (`code` / `message`) the
 * switch returns to the client.
 *
 * Covered end to end by the onboarding e2e journeys
 * (`apps/web/e2e/specs/hr-onboarding.e2e.ts`): an open instance and a
 * draft settlement each refuse the switch with their blocker code, and
 * a completed instance / approved settlement switch off cleanly.
 */
export async function onboardingModuleFacts(
  tx: DB | Tx,
  orgId: string,
): Promise<ModuleInUseBlocker[]> {
  const { blockers } = await canDisableOnboarding(
    {
      instances: createChecklistInstanceRepository({ db: tx }),
      settlements: createFinalSettlementRepository({ db: tx }),
    },
    orgId,
  )
  return blockers.map((blocker) => ({
    code: blocker.code,
    message: blocker.what,
  }))
}
