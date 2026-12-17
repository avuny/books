/**
 * #1176: a guard over every form schema in the app, not just the nine that
 * carried a literal when the issue was written.
 *
 * The issue's own method note (7810580302) says the original scan failed twice:
 * it only looked at zod `message:` arguments, so thrown English strings were
 * invisible, and it only looked inside the files someone had already noticed,
 * so nine schemas outside the table were never in scope. This test fixes both:
 * it enumerates every form schema under src/features, module by module, and
 * matches zod message arguments, refine and bound string arguments, and thrown
 * Error strings.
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
  { name: "thrown error", pattern: /throw new Error\(\s*"([^"]*)"/g },
]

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
          offenders.push(
            `${file.replace(resolve(here, "../../../.."), "")}:${line} ${name} -> ${JSON.stringify(value)}`
          )
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
