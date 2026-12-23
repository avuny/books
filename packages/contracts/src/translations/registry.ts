/**
 * The fields-only translation registry (#1946 Phase 0).
 *
 * The registry describes which fields are translatable and their limits. It does
 * not generate contracts: every contract stays hand-written, because a generated
 * schema hides the field's own validation from the reviewer.
 */
import { isExcludedTranslationField } from "./exclusions.js"

export interface TranslatableFieldSpec {
  /** Optional per-field limit for a translated value. Omitted means unset. */
  maxLength?: number
}

export type TranslatableFieldRegistry = Readonly<Record<string, TranslatableFieldSpec>>

/**
 * A field is translatable only when the registry opts it in AND it is not on the
 * named exclusion list. Employee names are excluded by that list (#1946), so a
 * registry that opts one in gets no translatable field rather than a translated
 * person's name.
 */
export const isTranslatableField = (
  registry: TranslatableFieldRegistry,
  field: string
): boolean => !isExcludedTranslationField(field) && Object.hasOwn(registry, field)

export const translatableFields = (registry: TranslatableFieldRegistry): string[] =>
  Object.keys(registry).filter((field) => !isExcludedTranslationField(field))
