// UI + validation only. No i18n, API, auth or navigation knowledge.

/**
 * Rate entry is in percent (#2254); the API contract stays in basis points
 * (D-TAX-5), so the conversion happens here, at the form boundary. Typing
 * `14` means 14% = 1400 bps — before this, the field took basis points
 * directly and `14` silently saved 0.14%.
 *
 * Basis points resolve to two decimal places of percent, so a third decimal
 * is refused rather than rounded: rounding a tax rate the person typed is a
 * different rate from the one they read back.
 */
export type PercentParse =
  | { ok: true; rateBps: number }
  | { ok: false; reason: "invalid" | "negative" | "aboveCeiling" }

/** Arabic-Indic digits and the Arabic decimal separator read as their Latin forms. */
function normalizeDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, ".")
    .replace(/٪/g, "%")
}

export function parseRatePercent(raw: string): PercentParse {
  const text = normalizeDigits(raw).trim().replace(/%$/, "").trim()
  if (text === "") return { ok: false, reason: "invalid" }
  if (/^-\d/.test(text)) return { ok: false, reason: "negative" }
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text)
  if (!match) return { ok: false, reason: "invalid" }
  const whole = Number(match[1])
  const fraction = Number((match[2] ?? "").padEnd(2, "0"))
  const rateBps = whole * 100 + fraction
  if (rateBps > 10000) return { ok: false, reason: "aboveCeiling" }
  return { ok: true, rateBps }
}
