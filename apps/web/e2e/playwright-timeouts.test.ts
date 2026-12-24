import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

/**
 * Every Playwright config in the repo sets its own action and navigation budget (#1813).
 *
 * Playwright defaults both to **no timeout**, so an action on a locator that never resolves waits
 * for the whole test budget and the report says only "Test timeout of 900000ms exceeded" - no line,
 * no locator, no reason. The #1092 onboarding journey spent fifteen minutes on a click that never
 * landed and could not say which line it was on; nine capture runs went to failures reported that
 * way before the budgets were set in that one config.
 *
 * A rendering test cannot catch this: the config is read by the runner before any page exists. The
 * shape of the files is what a unit test can check, the same way `locale-threading.test.ts` checks
 * call sites the capture harness cannot see.
 *
 * It lives in `e2e/` because that tsconfig carries `node` types: a test that reads files by path
 * needs them, and `src/` deliberately does not have them. The configs sit in other apps, so they are
 * read with `node:fs` rather than Vite's `?raw`, which is the right tool only for a file inside the
 * app being built.
 */
const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../../..")

const CONFIGS = [
  "apps/web/playwright.config.ts",
  "apps/web/playwright.captures.config.ts",
  "apps/platform-web/playwright.captures.config.ts",
  "apps/platform-web/playwright.journey.config.ts",
] as const

/** Directories that never hold a config we ship: vendored code, build output, reports, VCS. */
const SKIP_DIRS = new Set([
  ".git",
  ".next",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "playwright-report",
  "test-results",
])

/** Every `playwright*.config.ts` under `root`, as root-relative POSIX paths, in a stable order. */
function findPlaywrightConfigs(root: string): string[] {
  const found: string[] = []
  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0
    )
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name))
      } else if (/^playwright.*\.config\.ts$/.test(entry.name)) {
        found.push(relative(root, join(dir, entry.name)).split("\\").join("/"))
      }
    }
  }
  walk(root)
  return found
}

/** A config's `use` block, or the whole file when `use` is written inline on one line. */
function useBlock(source: string): string {
  const start = source.indexOf("use:")
  if (start === -1) return ""
  const open = source.indexOf("{", start)
  if (open === -1) return ""
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1
    else if (source[i] === "}") {
      depth -= 1
      if (depth === 0) return source.slice(open, i + 1)
    }
  }
  return source.slice(open)
}

describe("every Playwright config bounds its actions and navigations (#1813)", () => {
  for (const path of CONFIGS) {
    it(`${path} sets actionTimeout and navigationTimeout`, () => {
      const source = readFileSync(resolve(repoRoot, path), "utf8")
      const block = useBlock(source)
      expect(block, `${path} has no use block`).not.toBe("")
      expect(block, `${path} leaves actionTimeout unbounded`).toMatch(
        /actionTimeout:\s*[0-9_]+\s*[,}]/
      )
      expect(block, `${path} leaves navigationTimeout unbounded`).toMatch(
        /navigationTimeout:\s*[0-9_]+\s*[,}]/
      )
    })
  }

  it("walks the repo and finds every Playwright config it checks", () => {
    // The walk is the guard: a `playwright*.config.ts` added anywhere later is found here and fails
    // until it is either bounded or explicitly excluded, so the list above cannot quietly go stale.
    const found = findPlaywrightConfigs(repoRoot).sort()
    expect(found).toEqual([...CONFIGS].sort())
  })

  it("finds a config that is added later, so the walk cannot pass on a stale list", () => {
    // Proves the walk in the direction that matters, on a scratch tree rather than the repo.
    const scratch = mkdtempSync(join(tmpdir(), "playwright-configs-"))
    try {
      mkdirSync(join(scratch, "apps", "web"), { recursive: true })
      mkdirSync(join(scratch, "node_modules", "ignored"), { recursive: true })
      writeFileSync(join(scratch, "apps", "web", "playwright.config.ts"), "")
      writeFileSync(
        join(
          scratch,
          "node_modules",
          "ignored",
          "playwright.vendored.config.ts"
        ),
        ""
      )
      expect(findPlaywrightConfigs(scratch)).toEqual([
        "apps/web/playwright.config.ts",
      ])
      writeFileSync(
        join(scratch, "apps", "web", "playwright.new.config.ts"),
        ""
      )
      expect(findPlaywrightConfigs(scratch).sort()).toEqual([
        "apps/web/playwright.config.ts",
        "apps/web/playwright.new.config.ts",
      ])
    } finally {
      rmSync(scratch, { recursive: true, force: true })
    }
  })
})
