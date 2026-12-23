import { LOCALES } from "@avuny/contracts"
import {
  TranslationErrorCode,
  validateTranslationWrite,
} from "@avuny/contracts/translations"

/**
 * Dual-write plan for one override field (#2073 overrides sub-slice).
 *
 * The English base stays in its nullable legacy column (`nameEn` / `labelEn` /
 * `descriptionEn`) until the drop slice; the map carries the other locales and
 * the legacy Arabic column stays written alongside it, so both shapes read
 * correctly through the switch.
 *
 * - A supplied map is validated by the shared helper (enabled locales from the
 *   contracts registry, the field's own limit); `en` inside the map means the base.
 * - A legacy value and the map must agree when both are sent: a conflict is
 *   refused rather than one silently winning (units pattern, #2071).
 * - Whichever surface carries Arabic, both stores get it.
 * - The override PUT is full-replace, so the planned map is the whole stored
 *   map: clearing a locale (legacy null, no map key) removes only its key, and
 *   clearing English nulls the base. There is no partial locale patch in this
 *   API, so no merge expression is needed.
 * - An empty-string legacy value (descriptions allow it) is absent, not a
 *   translation, and never enters the map.
 */
export type OverrideFieldWrite =
  | {
      ok: true
      base: string | null
      legacyAr: string | null
      translations: Record<string, string>
    }
  | { ok: false; error: TranslationErrorCode; msg: string }

export function planOverrideFieldWrite(input: {
  base: string | null
  legacyAr: string | null
  map?: Record<string, string>
  maxLength: number
  field: string
}): OverrideFieldWrite {
  let base = input.base
  let legacyAr = input.legacyAr
  const translations: Record<string, string> = {}

  if (input.map !== undefined) {
    const validated = validateTranslationWrite(input.map, {
      enabledLocales: LOCALES,
      maxLength: input.maxLength,
    })
    if (!validated.ok) {
      const issue = validated.issues[0]!
      return { ok: false, error: issue.code, msg: issue.message }
    }
    if (validated.base !== undefined) {
      if (base !== null && base !== validated.base) {
        return {
          ok: false,
          error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
          msg: `${input.field}: the English value and the map's en entry disagree`,
        }
      }
      base = validated.base
    }
    Object.assign(translations, validated.translations)
  }

  const mapAr = translations.ar
  if (mapAr !== undefined) {
    if (legacyAr !== null && legacyAr !== "" && legacyAr !== mapAr) {
      return {
        ok: false,
        error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        msg: `${input.field}: the Arabic value and the map's ar entry disagree`,
      }
    }
    legacyAr = mapAr
  } else if (legacyAr !== null && legacyAr !== "") {
    translations.ar = legacyAr
  }

  return { ok: true, base, legacyAr, translations }
}
