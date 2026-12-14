import { describe, expect, it } from "vitest"
import en from "./locales/en.json" with { type: "json" }
import ar from "./locales/ar.json" with { type: "json" }
import { MODE_ACCESS_STATES, MODE_ACCESS_WARNING_CODES } from "./mode-access.js"

function getLeafPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  const paths: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    const fullPath = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      paths.push(...getLeafPaths(value as Record<string, unknown>, fullPath))
    } else {
      paths.push(fullPath)
    }
  }
  return paths
}

function getValue(obj: Record<string, unknown>, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, part) => {
    if (acc !== null && typeof acc === "object") {
      return (acc as Record<string, unknown>)[part]
    }
    return undefined
  }, obj)
}

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{([a-zA-Z0-9_-]+)\}/g) ?? []
  return matches.sort()
}

const modeAccessEn = (en as Record<string, any>).modeAccess as Record<
  string,
  unknown
>
const modeAccessAr = (ar as Record<string, any>).modeAccess as Record<
  string,
  unknown
>

describe("role locales (role namespace)", () => {
  it("en.json and ar.json have identical keys", () => {
    expect(getLeafPaths(en).sort()).toEqual(getLeafPaths(ar).sort())
  })

  it("placeholders match between en.json and ar.json", () => {
    for (const path of getLeafPaths(en)) {
      const enText = getValue(en, path)
      const arText = getValue(ar, path)
      if (typeof enText !== "string" || typeof arText !== "string") continue
      expect({ path, placeholders: extractPlaceholders(arText) }).toEqual({
        path,
        placeholders: extractPlaceholders(enText),
      })
    }
  })

  it("no translation is empty or untranslated whitespace", () => {
    for (const path of getLeafPaths(en)) {
      for (const [lang, value] of [
        ["en", getValue(en, path)],
        ["ar", getValue(ar, path)],
      ] as const) {
        if (typeof value !== "string") continue
        expect({ path, lang, filled: value.trim().length > 0 }).toEqual({
          path,
          lang,
          filled: true,
        })
      }
    }
  })
})

describe("role locales: Mode Access section (P2-05, SPEC 4.6)", () => {
  it("has a title, a description and a hint for every state", () => {
    for (const [lang, section] of [
      ["en", modeAccessEn],
      ["ar", modeAccessAr],
    ] as const) {
      expect({ lang, title: typeof section.title }).toEqual({
        lang,
        title: "string",
      })
      expect({ lang, description: typeof section.description }).toEqual({
        lang,
        description: "string",
      })
      const states = section.states as Record<string, string>
      const hints = section.stateHint as Record<string, string>
      for (const state of MODE_ACCESS_STATES) {
        const filled = (value: string | undefined) =>
          (value ?? "").trim().length > 0
        expect({ lang, state, label: filled(states[state]) }).toEqual({
          lang,
          state,
          label: true,
        })
        expect({ lang, state, hint: filled(hints[state]) }).toEqual({
          lang,
          state,
          hint: true,
        })
      }
    }
  })

  it("has a message for every ModeAccessWarning code, with the right placeholders", () => {
    const expected: Record<string, string[]> = {
      mode_without_destination: ["{mode}"],
      permission_without_mode: ["{mode}", "{permission}"],
    }
    for (const [lang, section] of [
      ["en", modeAccessEn],
      ["ar", modeAccessAr],
    ] as const) {
      const warnings = section.warnings as Record<string, string>
      for (const code of MODE_ACCESS_WARNING_CODES) {
        expect({ lang, code, message: warnings[code] }).toEqual({
          lang,
          code,
          message: expect.stringContaining(expected[code]![0]!),
        })
        expect({
          lang,
          code,
          placeholders: extractPlaceholders(warnings[code]!),
        }).toEqual({
          lang,
          code,
          placeholders: [...expected[code]!].sort(),
        })
      }
    }
  })
})
