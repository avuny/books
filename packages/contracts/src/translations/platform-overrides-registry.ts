/**
 * Translatable fields for the platform overrides sub-slice (#2073).
 *
 * Module and sidebar overrides are the first platform fields to opt in, after
 * the HR departments pilot and units. The limits are the fields' existing
 * ones, not numbers invented for translations, and the entry declares fields
 * only: the `*_translations` columns and their read/write paths arrive with
 * the sub-slice, in its own PR.
 *
 * Overrides keep per-locale inherit (#2073 inventory): a nullable English
 * base is the English override, and an absent map key inherits the registry
 * value for that locale. There is no plain English-base fallback here.
 */
import {
  MODULE_OVERRIDE_DESCRIPTION_MAX,
  MODULE_OVERRIDE_NAME_MAX,
} from "../platform-admin/module-overrides.js"
import { SIDEBAR_OVERRIDE_LABEL_MAX } from "../sidebar/overrides.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const PLATFORM_OVERRIDE_TRANSLATABLE_FIELDS = {
  "moduleOverride.name": { maxLength: MODULE_OVERRIDE_NAME_MAX },
  "moduleOverride.description": { maxLength: MODULE_OVERRIDE_DESCRIPTION_MAX },
  "sidebarOverride.label": { maxLength: SIDEBAR_OVERRIDE_LABEL_MAX },
} as const satisfies TranslatableFieldRegistry
