import { z } from "@avuny/zod"

/* ---------- Tax name_translations backfill (#2075) ---------- */

export const TaxNameTranslationsBackfillTableReportSchema = z.object({
  /** Rows in scope for this table. Each is eligible or under exactly one skip. */
  considered: z.number().int(),
  /** Empty `name_translations` + non-empty `name_ar`: the only rows filled. */
  eligibleIds: z.array(z.string().uuid()),
  /** Filled this run (always empty on a dry run). */
  filledIds: z.array(z.string().uuid()),
  /** Already carries an `ar` translation: a decision, never overwritten. */
  skippedAlreadyHasArabic: z.number().int(),
  /** Map populated without `ar`: reported, not merged into. */
  skippedTranslationsPopulated: z.number().int(),
  /** Empty map but blank `name_ar`: nothing to fill from. */
  skippedNoArabicName: z.number().int(),
})
export type TaxNameTranslationsBackfillTableReport = z.infer<
  typeof TaxNameTranslationsBackfillTableReportSchema
>

export const TaxNameTranslationsBackfillReportSchema = z.object({
  dryRun: z.boolean(),
  /** Totals across tax_classes + tax_groups + tax_codes. */
  considered: z.number().int(),
  /** Total eligible across the three tables: the --confirm-eligible count. */
  eligibleCount: z.number().int(),
  filledCount: z.number().int(),
  skippedAlreadyHasArabic: z.number().int(),
  skippedTranslationsPopulated: z.number().int(),
  skippedNoArabicName: z.number().int(),
  taxClasses: TaxNameTranslationsBackfillTableReportSchema,
  taxGroups: TaxNameTranslationsBackfillTableReportSchema,
  taxCodes: TaxNameTranslationsBackfillTableReportSchema,
})
export type TaxNameTranslationsBackfillReport = z.infer<
  typeof TaxNameTranslationsBackfillReportSchema
>
