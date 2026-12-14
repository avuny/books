import { describe, expect, it } from "vitest"

import { missingLocaleLabel, missingLocales } from "./missing-locale"

describe("missingLocales", () => {
  it("counts an absent locale and an empty string the same way, as LR1 does", () => {
    expect(missingLocales({ en: "Home" })).toEqual(["ar"])
    expect(missingLocales({ en: "Home", ar: "" })).toEqual(["ar"])
    expect(missingLocales({})).toEqual(["en", "ar"])
    expect(missingLocales(undefined)).toEqual(["en", "ar"])
  })

  it("counts whitespace as empty, because a space is not a translation", () => {
    expect(missingLocales({ en: "Home", ar: "   " })).toEqual(["ar"])
    expect(missingLocales({ en: "\n\t", ar: "الرئيسية" })).toEqual(["en"])
  })

  it("returns nothing when every locale has text", () => {
    expect(missingLocales({ en: "Home", ar: "الرئيسية" })).toEqual([])
  })

  it("names the missing locales in one phrase", () => {
    expect(missingLocaleLabel(["ar"])).toBe("Arabic")
    expect(missingLocaleLabel(["en", "ar"])).toBe("English and Arabic")
  })
})
