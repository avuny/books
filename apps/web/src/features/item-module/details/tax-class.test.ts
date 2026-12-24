import { describe, expect, it } from "vitest"
import { taxClassText } from "./tax-class"

const STD = {
  id: "c-1",
  code: "STD",
  nameEn: "Standard goods",
  nameAr: "بضائع قياسية",
}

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
