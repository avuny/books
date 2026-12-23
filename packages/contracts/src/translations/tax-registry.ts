/**
 * Translatable fields for tax classes, groups and codes (#2075).
 *
 * Tax labels were the next slice in the #1935 order after units. The limit is
 * the tax name's existing one (`TAX_NAME_MAX_LENGTH`), not a number invented
 * for translations, and each entry declares a field only: the columns and
 * their read paths arrive with the slice, in its own PR. Label copy itself is
 * left empty for the owner; this registry ships the mechanism only.
 */
import { TAX_NAME_MAX_LENGTH } from "../tax/constants.js"
import type { TranslatableFieldRegistry } from "./registry.js"

export const TAX_TRANSLATABLE_FIELDS = {
  "taxClass.name": { maxLength: TAX_NAME_MAX_LENGTH },
  "taxGroup.name": { maxLength: TAX_NAME_MAX_LENGTH },
  "taxCode.name": { maxLength: TAX_NAME_MAX_LENGTH },
} as const satisfies TranslatableFieldRegistry
