/**
 * The first declared translatable field (#1946 Phase 0).
 *
 * This is a declaration, not a migration: it says which field the HR departments
 * pilot will translate and what its limit is. The `name_translations` column and
 * the backfill from the legacy `nameEn` / `nameAr` columns arrive with the pilot,
 * in its own PR, with the migration number taken against the live `dev` journal
 * at press time. Nothing here creates a column, so nothing here changes a schema.
 *
 * The limit is the field's existing one (`ORG_STRUCTURE_NAME_MAX_LENGTH`), not a
 * number invented for translations.
 */
import { ORG_STRUCTURE_NAME_MAX_LENGTH } from "../org-structure/constants.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const PILOT_TRANSLATABLE_FIELDS = {
  "hrDepartment.name": { maxLength: ORG_STRUCTURE_NAME_MAX_LENGTH },
} as const satisfies TranslatableFieldRegistry
