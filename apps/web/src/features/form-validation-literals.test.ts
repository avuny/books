/**
 * #1176: a guard over every form schema in the app, not just the nine that
 * carried a literal when the issue was written.
 *
 * The issue's own method note (7810580302) says the original scan failed twice:
 * it only looked at zod `message:` arguments, so thrown English strings were
 * invisible, and it only looked inside the files someone had already noticed,
 * so nine schemas outside the table were never in scope. This test fixes both:
 * it enumerates every form schema under src/features, module by module, and
 * matches zod message arguments, refine and bound string arguments, regex
 * string arguments, and thrown Error strings.
 *
 * #1788 added two things. A `.regex(re, "literal")` is a user-facing string the
 * old patterns could not see (it hid `"Invalid date"` and `"Invalid id"` in the
 * employee schema), so it is matched now. And a bound with no message at all
 * has no string to match, which is how six schemas answered an untouched
 * submit with zod's own English through #1176; those are counted per file in
 * `BOUNDS_WITHOUT_MESSAGE` below.
 *
 * Machine codes are not prose and are allowed: the expenses schemas return
 * `{ ok: false, message: "invalid-money" }`, which no user ever sees. The rule
 * is therefore "a message string containing ASCII letters that is not a
 * lowercase-with-dashes code is a literal that would render in English".
 */

import { describe, expect, it } from "vitest"

/**
 * Every form schema under this directory, read at build time. A `?raw` glob
 * keeps the guard inside the app's own type environment (the precedent is
 * `role-module/lib/mode-catalog-url.test.ts`), so it needs no node types.
 */
const SCHEMA_SOURCES = import.meta.glob("./*/forms/*-schema.ts", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

const PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "zod message", pattern: /message:\s*"([^"]*)"/g },
  { name: "refine message", pattern: /\.refine\(\s*[^,]+,\s*"([^"]*)"/g },
  {
    name: "bound message",
    pattern: /\.(?:min|max|length)\(\s*\d+\s*,\s*"([^"]*)"/g,
  },
  { name: "regex message", pattern: /\.regex\(\s*[^,]+,\s*"([^"]*)"/g },
  { name: "thrown error", pattern: /throw new Error\(\s*"([^"]*)"/g },
]

/** `.min(3)`, `.max(200)`, `.length(4)`: a bound that falls back to zod's English. */
const BARE_BOUND = /\.(?:min|max|length)\(\s*\d+\s*\)/g

/**
 * Bounds with no message, per file. Each of these is a bound an untouched
 * create submit cannot reach: a maximum on text the user has to type past, on
 * a form that cannot open on an empty value. Every bound an untouched submit
 * could hit was removed by #1788, and the behavioural probe in
 * `form-validation-empty-submit-all.test.ts` now covers the whole directory,
 * so the class cannot come back through a default.
 *
 * This is a count, not a skip: a new bare bound in any file, or one more in a
 * listed file, fails the second test, and the counts may only go down.
 */
const BOUNDS_WITHOUT_MESSAGE: Record<string, number> = {
  "./onboarding-module/forms/checklist-template-item-form-schema.ts": 2,
  "./onboarding-module/forms/final-settlement-line-form-schema.ts": 3,
  "./performance-module/forms/review-form-schema.ts": 2,
  "./performance-module/forms/review-template-form-schema.ts": 3,
  "./recruitment-module/forms/applicant-form-schema.ts": 2,
  "./recruitment-module/forms/interview-form-schema.ts": 2,
  "./recruitment-module/forms/job-opening-form-schema.ts": 3,
  "./recruitment-module/forms/offer-form-schema.ts": 2,
}

const isMachineCode = (value: string) => /^[a-z0-9-]+$/.test(value)
const hasAsciiLetters = (value: string) => /[A-Za-z]/.test(value)

describe("form schemas carry no user-facing English literal (#1176)", () => {
  it("finds the schema files it is meant to guard", () => {
    // A guard that silently scans nothing would pass forever.
    expect(Object.keys(SCHEMA_SOURCES).length).toBeGreaterThanOrEqual(40)
  })

  it("every message in every form schema comes from copy, not a literal", () => {
    const offenders: string[] = []
    for (const [file, source] of Object.entries(SCHEMA_SOURCES)) {
      for (const { name, pattern } of PATTERNS) {
        for (const match of source.matchAll(pattern)) {
          const value = match[1]
          if (!hasAsciiLetters(value) || isMachineCode(value)) continue
          const line = source.slice(0, match.index ?? 0).split("\n").length
          offenders.push(`${file}:${line} ${name} -> ${JSON.stringify(value)}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it("counts the bounds that still fall back to a zod default (#1788)", () => {
    const counted: Record<string, number> = {}
    for (const [file, source] of Object.entries(SCHEMA_SOURCES)) {
      const bare = source.match(BARE_BOUND)?.length ?? 0
      if (bare > 0) counted[file] = bare
    }
    expect(counted).toEqual(BOUNDS_WITHOUT_MESSAGE)
  })
})
