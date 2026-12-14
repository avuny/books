import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }

function leafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafPaths(value as Record<string, unknown>, path)
      : [path]
  })
}

function leafEntries(
  obj: Record<string, unknown>,
  prefix = ""
): Array<[string, string]> {
  return Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return value !== null && typeof value === "object"
      ? leafEntries(value as Record<string, unknown>, path)
      : [[path, String(value)] as [string, string]]
  })
}

describe("unit locales", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort())
  })

  it("gives the type column and the scope column different labels in both locales", () => {
    // Two columns sat side by side reading النوع and النوع in Arabic, so an operator could not tell
    // the measurement type from the scope. The English pair was already distinct.
    expect(en.table.type).not.toEqual(en.table.scope)
    expect(ar.table.type).not.toEqual(ar.table.scope)
    expect(en.details.type).not.toEqual(en.details.scope)
    expect(ar.details.type).not.toEqual(ar.details.scope)
  })

  it("translates scope as النطاق, the word the rest of the app uses for it", () => {
    expect(ar.table.scope).toBe("النطاق")
    expect(ar.details.scope).toBe("النطاق")
  })

  it("keeps every header and field label distinct in the groups that sit side by side", () => {
    // Only the label sets that render beside each other: a title and a button may legitimately say
    // the same words, a table header and the header next to it may not.
    for (const [locale, file] of [
      ["en", en],
      ["ar", ar],
    ] as const) {
      for (const group of ["table", "details"] as const) {
        const entries = Object.entries(file[group] as Record<string, string>)
        const texts = entries.map(([, text]) => text)
        expect(
          texts,
          `${locale} ${group} repeats a label: ${entries
            .map(([key, text]) => `${key}="${text}"`)
            .join(", ")}`
        ).toHaveLength(new Set(texts).size)
      }
    }
  })
})
