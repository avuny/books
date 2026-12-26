/**
 * Hand-written schemas for the shared translations contract (#1946 Phase 0).
 *
 * These describe the wire shape only. The semantic rules (base handling, enabled
 * locales, fallback) live in `validation.ts` and `resolver.ts`, so a caller cannot
 * get a different answer by validating in one place and resolving in another.
 */
import { z } from "@avuny/zod"
import { normalizeLocaleTag } from "./resolver.js"

/** A stored map: canonical locale tag to text. The base locale is never a key. */
export const TranslationMapSchema = z.record(z.string(), z.string().min(1))

/** A locale tag in the shape the resolver can look up (`ar`, `ar-eg`, `zh-hant`). */
export const TranslationLocaleSchema = z
  .string()
  .refine((tag) => normalizeLocaleTag(tag) !== null, {
    message: "Locale must be a BCP-47-shaped tag, for example ar or ar-EG",
  })

/** A write map: the same shape, and `en` is allowed because it means the base. */
export const TranslationWriteMapSchema = z.record(TranslationLocaleSchema, z.string().min(1))

/** The fields-only registry: a field name and its limits, nothing per language. */
export const TranslatableFieldSpecSchema = z.object({
  maxLength: z.number().int().positive().optional(),
})

export const TranslatableFieldRegistrySchema = z.record(z.string(), TranslatableFieldSpecSchema)

export type TranslationMapInput = z.infer<typeof TranslationMapSchema>
export type TranslationWriteMapInput = z.infer<typeof TranslationWriteMapSchema>
