/**
 * Per-stage budget for one seed call inside a real-database test (#1031).
 *
 * A bare vitest timeout says only "this test took 30 s". That is why the plan-seed flake kept
 * being re-run instead of diagnosed: the log could not say whether the database was slow, a lock
 * was held, or the seed looped. Wrapping each seed call in `seedStage` names the stage and its
 * elapsed time, so a slow run fails on the stage that was slow rather than on the test.
 *
 * The budget is a diagnosis, not a workaround: a stage that exceeds it is telling us the seed is
 * slow, and raising the budget hides that. Keep the project timeout in vitest.config.ts as it is.
 */
export const SEED_STAGE_BUDGET_MS = 10_000

export async function seedStage<T>(
  stage: string,
  run: () => Promise<T>,
  budgetMs: number = SEED_STAGE_BUDGET_MS
): Promise<T> {
  const startedAt = Date.now()
  const result = await run()
  const elapsedMs = Date.now() - startedAt
  if (elapsedMs > budgetMs) {
    throw new Error(
      `Seed stage "${stage}" took ${elapsedMs} ms, over its ${budgetMs} ms budget. ` +
        `The seed is the slow part, not the assertion: measure this stage before raising any timeout.`
    )
  }
  return result
}
