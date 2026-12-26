#!/usr/bin/env node
/**
 * Mode-registry consumer guard (#625 slice 4, criterion 6).
 *
 * "No fixed App Mode list remains as a competing source of truth" is only durable if a new
 * consumer of the fixed list cannot land unnoticed. The registry (`APP_MODES`, `MODE_IDS`,
 * `REGISTERED_MODE_IDS`) is legitimate derivation/seed input and, in named places, a labelled
 * fallback or a recorded exception — every such place is allowlisted below with its
 * classification and reason (coordinator rulings, board #1997 comment 7936657755). Anything
 * else that names one of these symbols in production source fails, and an allowlist entry
 * whose symbol has gone also fails, so the list shrinks in the same change that removes a
 * consumer instead of rotting.
 *
 * Usage: node scripts/check-mode-registry-consumers.mjs
 *
 * Source only: no build, no database. Test/spec files are exempt — a fixture may name the
 * registry; production code may not, beyond the allowlist. The self-test runs first and on
 * every run, so a matcher that has stopped matching fails here instead of reporting a clean
 * tree — a guard that cannot fail is not a guard.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const SYMBOLS = ["APP_MODES", "MODE_IDS", "REGISTERED_MODE_IDS"]
const SYMBOL_PATTERN = new RegExp(`\\b(${SYMBOLS.join("|")})\\b`, "g")

/**
 * Every production consumer of the fixed mode list, classified. Classifications are the
 * criterion-6 vocabulary: `definition`, `derivation`, `seed`, `labelled-fallback`,
 * `named-exception`, `recorded-remainder`. A new entry needs a ruling, not just a reason.
 */
export const ALLOWLIST = [
  {
    path: "packages/contracts/src/modes/registry.ts",
    symbol: "APP_MODES",
    classification: "definition",
    reason:
      "the code-owned registry itself; catalog/seed derivation reads it, user-facing paths read the organization catalog",
  },
  {
    path: "packages/contracts/src/modes/constants.ts",
    symbol: "MODE_IDS",
    classification: "definition",
    reason:
      "the fixed id list and ModeId type; ModeIdSchema is pattern-only, not this enum",
  },
  {
    path: "packages/contracts/src/modes/constants.ts",
    symbol: "REGISTERED_MODE_IDS",
    classification: "definition",
    reason:
      "registry ids plus retired ids, recognised so stored grants are not dropped before migration",
  },
  {
    path: "packages/contracts/src/modes/derive.ts",
    symbol: "APP_MODES",
    classification: "derivation",
    reason:
      "pure registry helpers (find/selectable/order/validate); no production caller takes a fixed-list answer as organization truth",
  },
  {
    path: "packages/contracts/src/app-catalog/catalog.ts",
    symbol: "APP_MODES",
    classification: "derivation",
    reason:
      "deriveAppModuleCatalog default source: ga modes derive the code-owned module catalog seed",
  },
  {
    path: "packages/contracts/src/platform-admin/general-business.ts",
    symbol: "APP_MODES",
    classification: "seed",
    reason: "General Business seed composition derived from the registry",
  },
  {
    path: "packages/contracts/src/role/system-roles.ts",
    symbol: "APP_MODES",
    classification: "seed",
    reason:
      "system-role Viewer mode grants derived at seed definition; grants are intersected with assigned modes at runtime",
  },
  {
    path: "apps/server/src/api/modules/role/role.seed.ts",
    symbol: "REGISTERED_MODE_IDS",
    classification: "seed",
    reason:
      "validates code-owned system-role definitions against the ids this build knows",
  },
  {
    path: "apps/server/src/api/modules/role/role.mode-access.ts",
    symbol: "APP_MODES",
    classification: "derivation",
    reason:
      "backfill planner/report derive reachable modes from registry destinations; grants intersect assignedModeIds, empty catalog grants nothing",
  },
  {
    path: "apps/server/src/api/modules/navigation/navigation.service.ts",
    symbol: "APP_MODES",
    classification: "labelled-fallback",
    reason:
      "legacy navigation endpoint: empty catalog keeps the registry list (out-of-the-box fallback, documented in the deps comment); kept per ruling, removal is a separate lane",
  },
  {
    path: "apps/server/src/api/modules/workspace/workspace.assemble.ts",
    symbol: "APP_MODES",
    classification: "labelled-fallback",
    reason:
      "layout fallback only when the stored layout is neither pos nor standard; catalog data wins, never-POS guard depends on it",
  },
  {
    path: "apps/mobile/src/features/workspace-module/lib/mobile-shell-state.ts",
    symbol: "APP_MODES",
    classification: "named-exception",
    reason:
      "mobile primaries: catalog-declared primaries intersected with server-offered, dual-gate destinations; contract change is a separate lane",
  },
  {
    path: "apps/mobile/src/lib/navigation/mobile-destinations.ts",
    symbol: "APP_MODES",
    classification: "named-exception",
    reason:
      "mobile primaries/readiness half of the dual gate; contract change is a separate lane",
  },
  {
    path: "packages/contracts/src/entitlement/new-org-defaults.ts",
    symbol: "MODE_IDS",
    classification: "recorded-remainder",
    reason:
      "defaultAppMode enum stays as the recorded fixed-list remainder per ruling",
  },
  {
    path: "apps/platform-web/src/features/platform-settings-module/new-org-defaults.tsx",
    symbol: "MODE_IDS",
    classification: "recorded-remainder",
    reason: "defaultAppMode picker over the recorded-remainder enum",
  },
]

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".turbo",
  ".next",
  ".vercel",
  ".wrangler",
  "dist",
  "build",
  "coverage",
])
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"])
const SCAN_ROOTS = ["apps", "packages"]

export const isTestFile = (relPath) =>
  /\.(test|spec)\.tsx?$/.test(relPath) || relPath.includes("/__tests__/")

/** Symbols named in one source text, as a sorted unique list. */
export function symbolsIn(text) {
  return [
    ...new Set([...text.matchAll(SYMBOL_PATTERN)].map((m) => m[1])),
  ].sort()
}

/**
 * Compare found consumers ([{path, symbol}]) against the allowlist.
 * Returns { unlisted, stale }: hits with no entry, and entries with no hit.
 */
export function diffConsumers(found, allowlist = ALLOWLIST) {
  const key = (e) => `${e.path}::${e.symbol}`
  const allowed = new Set(allowlist.map(key))
  const seen = new Set(found.map(key))
  return {
    unlisted: found.filter((e) => !allowed.has(key(e))),
    stale: allowlist.filter((e) => !seen.has(key(e))),
  }
}

function listFiles(root, dir, into) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name))
        listFiles(root, path.join(dir, entry.name), into)
    } else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) {
      into.push(
        path
          .relative(root, path.join(dir, entry.name))
          .split(path.sep)
          .join("/")
      )
    }
  }
  return into
}

export function scanTree(root) {
  const found = []
  for (const scanRoot of SCAN_ROOTS) {
    const dir = path.join(root, scanRoot)
    if (!fs.existsSync(dir)) continue
    for (const relPath of listFiles(root, dir, [])) {
      if (isTestFile(relPath)) continue
      const text = fs.readFileSync(path.join(root, relPath), "utf8")
      for (const symbol of symbolsIn(text))
        found.push({ path: relPath, symbol })
    }
  }
  return found.sort((a, b) =>
    `${a.path}::${a.symbol}`.localeCompare(`${b.path}::${b.symbol}`)
  )
}

function selfTest() {
  const planted = symbolsIn(
    'import { APP_MODES } from "@avuny/contracts/modes"'
  )
  if (planted.length !== 1 || planted[0] !== "APP_MODES") {
    throw new Error(
      "self-test: matcher did not find a planted APP_MODES import"
    )
  }
  const { unlisted, stale } = diffConsumers(
    [{ path: "apps/web/src/planted.ts", symbol: "APP_MODES" }],
    []
  )
  if (unlisted.length !== 1 || stale.length !== 0) {
    throw new Error("self-test: an unlisted consumer was not reported")
  }
  const shrunk = diffConsumers(
    [],
    [
      {
        path: "apps/web/src/gone.ts",
        symbol: "MODE_IDS",
        classification: "derivation",
        reason: "x",
      },
    ]
  )
  if (shrunk.stale.length !== 1) {
    throw new Error("self-test: a stale allowlist entry was not reported")
  }
}

function main() {
  selfTest()
  const root = process.cwd()
  const found = scanTree(root)
  const { unlisted, stale } = diffConsumers(found)
  if (unlisted.length === 0 && stale.length === 0) {
    console.log(
      `ok   mode-registry consumers: ${found.length} production consumer(s), all classified in the allowlist`
    )
    return
  }
  for (const e of unlisted) {
    console.error(
      `FAIL unlisted mode-registry consumer: ${e.path} names ${e.symbol} — read the organization catalog instead, or land a ruling and classify it in scripts/check-mode-registry-consumers.mjs`
    )
  }
  for (const e of stale) {
    console.error(
      `FAIL stale allowlist entry: ${e.path} no longer names ${e.symbol} — shrink the allowlist in the same change`
    )
  }
  process.exit(1)
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
)
  main()
