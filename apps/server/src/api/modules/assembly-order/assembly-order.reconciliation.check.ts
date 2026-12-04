import { getAssemblyReconciliation } from "./reports/deps.js"

/**
 * AC15: the reconciliation invariants hold after a scenario. Called at the end of every post and reverse
 * integration scenario, so a regression fails the scenario that caused it instead of a later job run.
 * Throws with the failing invariant ids and their first offenders.
 */
export async function assertAssemblyReconciled(orgId: string): Promise<void> {
  const result = await getAssemblyReconciliation().reconcile(orgId)
  const failing = result.invariants.filter((i) => i.status === "fail")
  if (failing.length === 0) return
  const detail = failing
    .map((i) => `${i.id} (${i.offenderCount}): ${JSON.stringify(i.offenders.slice(0, 3))}`)
    .join(" | ")
  throw new Error(`assembly reconciliation failed: ${detail}`)
}
