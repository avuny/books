/**
 * Translatable fields for the platform versioned-rows sub-slice (#2073).
 *
 * Per-version mode and section labels opt in last, after the overrides and
 * catalog sub-slices. The limit is the label field's existing one, not a
 * number invented for translations, and the entry declares fields only: the
 * `label_translations` columns and their read/write paths arrive with the
 * sub-slice, in its own PR.
 *
 * The `label_en` columns stay the canonical English bases until the
 * drop/rename slice; the maps carry the other locales and the legacy
 * `label_ar` columns stay written alongside them through the switch.
 * Published versions are immutable: the option-A backfill is the only write
 * to published rows and preserves every rendered label; dual-write applies
 * to drafts and new versions only.
 */
import { BA_LABEL_MAX_LENGTH } from "../platform-admin/business-applications.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const PLATFORM_VERSIONED_TRANSLATABLE_FIELDS = {
  "businessApplicationVersionMode.label": { maxLength: BA_LABEL_MAX_LENGTH },
  "businessApplicationVersionSection.label": {
    maxLength: BA_LABEL_MAX_LENGTH,
  },
} as const satisfies TranslatableFieldRegistry
