/**
 * Translatable fields for the platform catalog sub-slice (#2073).
 *
 * App types and business applications opt in after the platform overrides
 * sub-slice. The limits are the fields' existing ones, not numbers invented
 * for translations, and the entry declares fields only: the
 * `*_translations` columns and their read/write paths arrive with the
 * sub-slice, in its own PR.
 *
 * The `*_en` columns stay the canonical English bases until the drop/rename
 * slice; the maps carry the other locales and the legacy `*_ar` columns stay
 * written alongside them through the switch.
 */
import { APP_TYPE_NAME_MAX_LENGTH } from "../platform-admin/app-types.js"
import {
  BA_DESCRIPTION_MAX_LENGTH,
  BA_LABEL_MAX_LENGTH,
} from "../platform-admin/business-applications.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const PLATFORM_CATALOG_TRANSLATABLE_FIELDS = {
  "appType.name": { maxLength: APP_TYPE_NAME_MAX_LENGTH },
  "businessApplication.label": { maxLength: BA_LABEL_MAX_LENGTH },
  "businessApplication.description": {
    maxLength: BA_DESCRIPTION_MAX_LENGTH,
  },
} as const satisfies TranslatableFieldRegistry
