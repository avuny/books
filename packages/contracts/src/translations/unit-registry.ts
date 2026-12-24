/**
 * Translatable fields for units (#2071).
 *
 * Units were the second field to opt in, after the HR departments pilot. The
 * limit is the unit name's existing one (`UNIT_NAME_MAX_LENGTH`), not a number
 * invented for translations, and the entry declares a field only: the column and
 * its read path arrive with the slice, in its own PR.
 */
import { UNIT_NAME_MAX_LENGTH } from "../unit/constants.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const UNIT_TRANSLATABLE_FIELDS = {
  "unit.name": { maxLength: UNIT_NAME_MAX_LENGTH },
} as const satisfies TranslatableFieldRegistry
