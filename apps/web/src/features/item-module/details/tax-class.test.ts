import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { taxClassText } from "./tax-class"

const STD = { id: "c-1", code: "STD", nameEn: "Standard goods", nameAr: "بضائع قياسية" }

describe("taxClassText (#1839)", () => {
  it("says the item has none rather than leaving the row blank", () => {
    expect(taxClassText(null, "en", "Not set")).toBe("Not set")
    expect(taxClassText(undefined, "en", "Not set")).toBe("Not set")
  })

  it("shows the name with its code so it can be matched on the tax classes screen", () => {
    expect(taxClassText(STD, "en", "Not set")).toBe("Standard goods (STD)")
  })

  it("uses the Arabic name for an Arabic interface", () => {
    expect(taxClassText(STD, "ar", "غير محدد")).toBe("بضائع قياسية (STD)")
    expect(taxClassText(STD, "ar-EG", "غير محدد")).toBe("بضائع قياسية (STD)")
  })

  it("falls back to the code when a name is missing", () => {
    expect(taxClassText({ ...STD, nameEn: "  " }, "en", "Not set")).toBe("STD")
  })
})

// The label the row renders comes from the item locale files, so a missing key would leave the row
// untitled in one language and nowhere else. Checked here because this module is where the row's
// text is decided.
describe("the tax class label exists in both locales (#1839)", () => {
  const dir = join(__dirname, "../../../../../../packages/contracts/src/item/locales")
  for (const lang of ["en", "ar"] as const) {
    it(`has details.taxClass in ${lang}`, () => {
      const messages = JSON.parse(readFileSync(join(dir, `${lang}.json`), "utf8"))
      expect(typeof messages.details.taxClass).toBe("string")
      expect(messages.details.taxClass.trim().length).toBeGreaterThan(0)
    })
  }
})
