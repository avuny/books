/**
 * The named allowlist exception (#1946 Phase 0).
 *
 * The approved v2 contract keeps employee names out of the translation map: a
 * person's name is written once and is not a translatable field, so it never
 * gains a `_translations` map and never appears in a fields-only registry.
 *
 * This list is the exception named out loud. A registry that tries to opt one of
 * these fields in fails instead of quietly translating a person's name.
 */
export const EXCLUDED_TRANSLATION_FIELDS = [
  "employee.firstName",
  "employee.lastName",
  "employee.fullName",
  "employee.nameEn",
  "employee.nameAr",
] as const

export type ExcludedTranslationField = (typeof EXCLUDED_TRANSLATION_FIELDS)[number]

const excluded = new Set<string>(EXCLUDED_TRANSLATION_FIELDS)

export const isExcludedTranslationField = (field: string): boolean => excluded.has(field)
