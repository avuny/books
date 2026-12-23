import { z } from "@avuny/zod"

/* ---------- HR departments name_translations backfill (#2063) ---------- */

export const HrDepartmentNameTranslationsBackfillReportSchema = z.object({
  dryRun: z.boolean(),
  /**
   * Non-deleted `hr_departments` rows in scope (all organisations, or only the
   * organisations the run named). Every considered row is either eligible or
   * counted under exactly one skip reason below.
   */
  considered: z.number().int(),
  /**
   * Departments whose `name_translations` is empty (`'{}'::jsonb`) and whose
   * legacy `name_ar` is non-empty: the only rows this run fills, with
   * `{"ar": name_ar}`.
   */
  eligibleDepartmentIds: z.array(z.string().uuid()),
  /** Departments filled this run (always empty on a dry run): the written report. */
  filledDepartmentIds: z.array(z.string().uuid()),
  /** Already carries an `ar` translation: a decision, never overwritten. */
  skippedAlreadyHasArabic: z.number().int(),
  /**
   * `name_translations` is populated but carries no `ar` entry. Reported, not
   * merged into: the candidate definition is an empty map, so a populated map
   * is somebody's write and this run does not add to it.
   */
  skippedTranslationsPopulated: z.number().int(),
  /** Empty map but no legacy Arabic name to fill from (blank `name_ar`). */
  skippedNoArabicName: z.number().int(),
})
export type HrDepartmentNameTranslationsBackfillReport = z.infer<
  typeof HrDepartmentNameTranslationsBackfillReportSchema
>
