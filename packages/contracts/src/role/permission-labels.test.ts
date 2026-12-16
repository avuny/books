import { describe, expect, it } from "vitest"
import {
  PERMISSION_ACTIONS,
  PERMISSION_RESOURCES,
} from "./permission-catalog.js"
import { PERMISSION_WILDCARD } from "./constants.js"
import { roleTranslationsAr as ar, roleTranslationsEn as en } from "./locales/index.js"

describe("permission resource labels (audit B12)", () => {
  for (const [name, locale] of [
    ["en", en],
    ["ar", ar],
  ] as const) {
    it(`${name} has a label for every permission resource`, () => {
      const labels = locale.labels.resources as Record<string, string>
      const missing = PERMISSION_RESOURCES.filter((r) => !labels[r])
      expect(missing).toEqual([])
    })
  }
})

describe("permission action labels (#1504)", () => {
  for (const [name, locale] of [
    ["en", en],
    ["ar", ar],
  ] as const) {
    it(`${name} has a label for every catalog action, and no label without an action`, () => {
      // The role editor falls back to the raw action name when a label is missing, so a
      // catalog action without a label renders as an English word on an Arabic screen.
      // Locale parity cannot catch that: both files can agree while both lack the key.
      const labels = locale.labels.actions as Record<string, string>
      const expected = new Set<string>([
        ...PERMISSION_ACTIONS,
        PERMISSION_WILDCARD,
      ])
      const missing = [...expected].filter((a) => !labels[a])
      const extra = Object.keys(labels).filter((a) => !expected.has(a))
      expect(missing).toEqual([])
      expect(extra).toEqual([])
    })
  }
})
