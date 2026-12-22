// Unit tests for scripts/check-mode-registry-consumers.mjs (#625 slice 4).
//
// The guard itself runs end to end against the real tree in CI; these tests pin the parts
// that make it a guard rather than a list: the matcher finds a planted consumer, an
// unlisted consumer fails, a stale allowlist entry fails, and test files are exempt.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  ALLOWLIST,
  diffConsumers,
  isTestFile,
  symbolsIn,
} from "./check-mode-registry-consumers.mjs"

test("symbolsIn finds each fixed-list symbol once, word-bounded", () => {
  assert.deepEqual(
    symbolsIn(
      'import { APP_MODES, MODE_IDS } from "@avuny/contracts/modes"\nAPP_MODES.map()'
    ),
    ["APP_MODES", "MODE_IDS"]
  )
  assert.deepEqual(symbolsIn("const REGISTERED_MODE_IDS_X = 1"), [])
  assert.deepEqual(symbolsIn("const modes = catalog.entries"), [])
})

test("an unlisted production consumer is reported", () => {
  const { unlisted, stale } = diffConsumers(
    [{ path: "apps/web/src/planted.ts", symbol: "APP_MODES" }],
    ALLOWLIST
  )
  assert.deepEqual(unlisted, [
    { path: "apps/web/src/planted.ts", symbol: "APP_MODES" },
  ])
  assert.equal(stale.length, ALLOWLIST.length)
})

test("a stale allowlist entry is reported so the list shrinks with the consumer", () => {
  const entry = {
    path: "apps/web/src/gone.ts",
    symbol: "MODE_IDS",
    classification: "derivation",
    reason: "fixture",
  }
  const { unlisted, stale } = diffConsumers([], [entry])
  assert.deepEqual(unlisted, [])
  assert.deepEqual(stale, [entry])
})

test("an exactly-matching tree is clean", () => {
  const found = ALLOWLIST.map(({ path, symbol }) => ({ path, symbol }))
  assert.deepEqual(diffConsumers(found, ALLOWLIST), { unlisted: [], stale: [] })
})

test("test and spec files are exempt, production files are not", () => {
  assert.equal(isTestFile("apps/web/src/modes.test.ts"), true)
  assert.equal(isTestFile("apps/server/src/role.service.spec.ts"), true)
  assert.equal(
    isTestFile("packages/sync/src/__tests__/mutations.test.ts"),
    true
  )
  assert.equal(isTestFile("apps/web/src/modes.ts"), false)
})

test("every allowlist entry carries a classification and a reason", () => {
  const classifications = new Set([
    "definition",
    "derivation",
    "seed",
    "labelled-fallback",
    "named-exception",
    "recorded-remainder",
  ])
  for (const entry of ALLOWLIST) {
    assert.ok(classifications.has(entry.classification), entry.path)
    assert.ok(entry.reason.length > 20, entry.path)
  }
  // The role service must never re-enter the list: its registry fallback was removed
  // fail-closed in this slice, and the guard is what keeps it removed.
  assert.ok(!ALLOWLIST.some((e) => e.path.includes("role/role.service.ts")))
})
