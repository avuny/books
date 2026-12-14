import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { AttachmentErrorCode } from "./index.js"

const keys = (o: Record<string, unknown>) => Object.keys(o).sort()

describe("attachment locales", () => {
  it("en and ar have identical keys", () => {
    expect(keys(ar.errors)).toEqual(keys(en.errors))
    expect(keys(ar.ui)).toEqual(keys(en.ui))
    expect(keys(ar.archive)).toEqual(keys(en.archive))
  })
  it("every error code has a translation in both locales", () => {
    for (const code of Object.values(AttachmentErrorCode)) {
      expect((en.errors as Record<string, string>)[code]).toBeTruthy()
      expect((ar.errors as Record<string, string>)[code]).toBeTruthy()
    }
  })
  it("placeholders match across locales", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const k of keys(en.ui))
      expect(ph((ar.ui as Record<string, string>)[k]!)).toEqual(
        ph((en.ui as Record<string, string>)[k]!)
      )
    for (const k of keys(en.archive))
      expect(ph((ar.archive as Record<string, string>)[k]!)).toEqual(
        ph((en.archive as Record<string, string>)[k]!)
      )
  })
})
