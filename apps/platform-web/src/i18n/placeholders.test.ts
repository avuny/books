// The platform admin app loads plain i18next (#2128): `apps/platform-web/src/i18n/i18n.ts` sets only
// `interpolation: { escapeValue: false }`, so i18next's default `{{ }}` delimiters apply.
//
// The tenant app is deliberately different: it registers `i18next-icu`, whose formatter uses single
// braces. That is why the shared contracts locale files carry `{name}` in module after module and those
// strings render correctly there. It is also why "the other files use single braces" is not a reason to
// use them here: the same string can be right in one app and wrong in the other.
//
// A single-brace placeholder in THIS app is not interpolated at all, so the user reads the literal text.
// Three such keys shipped in the organisation tax section (#2118, #2123) and every test passed, because
// that section's test mocks `t` as `key => key`. This guard therefore reads the resources the app
// actually loads, not a stand-in for them.
import { describe, expect, it } from "vitest"

import { platformAdminTranslationsEn } from "@avuny/contracts/platform-admin"

import common from "@/i18n/locales/en/common.json"

/** A single-brace placeholder, e.g. `{count}`, and not the inner half of `{{count}}`. */
const SINGLE_BRACE = /(?<!\{)\{[A-Za-z][A-Za-z0-9_]*\}(?!\})/
/** An i18next double-brace placeholder, e.g. `{{count}}`. */
const DOUBLE_BRACE = /\{\{[A-Za-z][A-Za-z0-9_]*\}\}/

const leaves = (node: unknown, prefix = ""): [string, string][] => {
  if (typeof node === "string") return [[prefix, node]]
  if (node === null || typeof node !== "object") return []
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
    leaves(value, prefix ? `${prefix}.${key}` : key)
  )
}

const offenders = (bundle: unknown, name: string): string[] =>
  leaves(bundle).flatMap(([key, text]) => {
    const match = SINGLE_BRACE.exec(text)
    return match ? [`${name}:${key} uses ${match[0]}`] : []
  })

describe("platform admin locale placeholders", () => {
  it("uses i18next double braces in every string the app loads", () => {
    // Both bundles `apps/platform-web/src/i18n/resources.ts` puts in front of the translator.
    expect([
      ...offenders(platformAdminTranslationsEn, "platform-admin"),
      ...offenders(common, "common"),
    ]).toEqual([])
  })

  it("still has interpolated strings, so the guard above is not passing on an empty set", () => {
    const interpolated = leaves(platformAdminTranslationsEn).filter(([, text]) => DOUBLE_BRACE.test(text))
    expect(interpolated.length).toBeGreaterThan(0)
  })
})
