import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { TaxErrorCode } from "./errors.js"

function leafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })
}

const placeholders = (text: string) => (text.match(/\{[a-zA-Z0-9_-]+\}/g) ?? []).sort()

describe("tax locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })

  it("every error code has a translation in both locales", () => {
    for (const code of Object.values(TaxErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeTruthy()
      expect((ar.errors as Record<string, string>)[code]).toBeTruthy()
    }
  })

  // The web app renders these strings with i18next-icu, where a placeholder is `{name}`. A doubled
  // brace is not an ICU placeholder, so `{{rules}}` reaches the screen as those exact characters: the
  // tax coverage notice showed "applies to {{direction}} lines" on every tax screen until #581's
  // screenshot evidence caught it. The test below could not see it, because `{{rules}}` contains a
  // well-formed `{rules}` inside it.
  it("has no doubled-brace placeholders, which ICU renders literally", () => {
    const flat = (o: Record<string, unknown>, p = ""): Record<string, string> =>
      Object.fromEntries(
        Object.entries(o).flatMap(([k, v]) =>
          v !== null && typeof v === "object"
            ? Object.entries(flat(v as Record<string, unknown>, p ? `${p}.${k}` : k))
            : [[p ? `${p}.${k}` : k, v as string]]
        )
      )
    for (const [name, locale] of [["en", en], ["ar", ar]] as const) {
      for (const [key, text] of Object.entries(flat(locale as Record<string, unknown>))) {
        expect(text.includes("{{") || text.includes("}}"), `${name}.${key}`).toBe(false)
      }
    }
  })

  it("uses single-brace placeholders that match across locales", () => {
    const flat = (o: Record<string, unknown>, p = ""): Record<string, string> =>
      Object.fromEntries(
        Object.entries(o).flatMap(([k, v]) =>
          v !== null && typeof v === "object"
            ? Object.entries(flat(v as Record<string, unknown>, p ? `${p}.${k}` : k))
            : [[p ? `${p}.${k}` : k, v as string]]
        )
      )
    const fe = flat(en)
    const fa = flat(ar)
    for (const key of Object.keys(fe)) {
      expect(placeholders(fa[key] ?? ""), key).toEqual(placeholders(fe[key] ?? ""))
    }
  })
})
