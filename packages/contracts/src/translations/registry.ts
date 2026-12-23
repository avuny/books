/**
 * The fields-only translation registry (#1946 Phase 0).
 *
 * The registry describes which fields are translatable and their limits. It does
 * not generate contracts: every contract stays hand-written, because a generated
 * schema hides the field's own validation from the reviewer.
 */
export interface TranslatableFieldSpec {
  /** Optional per-field limit for a translated value. Omitted means unset. */
  maxLength?: number
}

export type TranslatableFieldRegistry = Readonly<Record<string, TranslatableFieldSpec>>

export const isTranslatableField = (
  registry: TranslatableFieldRegistry,
  field: string
): boolean => Object.hasOwn(registry, field)

export const translatableFields = (registry: TranslatableFieldRegistry): string[] =>
  Object.keys(registry)
