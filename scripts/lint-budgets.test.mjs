import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { checkBudgets, budgetsFromReport, lintablePackages } from "./lint-report.mjs"

const pkg = (name, problems, state = problems ? "warnings" : "clean") => ({ name, problems, state, files: 1, rules: [] })

describe("checkBudgets — the ratchet (#1841)", () => {
  it("passes when every package is at or under its budget", () => {
    const { ok, violations } = checkBudgets({
      report: { complete: true, packages: [pkg("a", 10), pkg("b", 0)] },
      budgets: { a: 10, b: 0 },
    })
    assert.equal(ok, true)
    assert.deepEqual(violations, [])
  })

  it("fails when a package goes over its budget, and says by how much", () => {
    const { ok, violations } = checkBudgets({ report: { complete: true, packages: [pkg("a", 11)] }, budgets: { a: 10 } })
    assert.equal(ok, false)
    assert.equal(violations[0].kind, "over-budget")
    assert.equal(violations[0].actual, 11)
    assert.match(violations[0].message, /\+1/)
  })

  it("fails when a package declares a lint script and has no budget", () => {
    const { ok, violations } = checkBudgets({ report: { complete: true, packages: [pkg("new-pkg", 0)] }, budgets: {} })
    assert.equal(ok, false)
    assert.equal(violations[0].kind, "no-budget")
  })

  it("fails when a lint script cannot run", () => {
    const { ok, violations } = checkBudgets({
      report: { complete: true, packages: [{ name: "a", problems: null, state: "broken", fatal: "Cannot find config" }] },
      budgets: { a: 0 },
    })
    assert.equal(ok, false)
    assert.equal(violations[0].kind, "cannot-run")
    assert.match(violations[0].message, /Cannot find config/)
  })

  it("fails when a budget outlives its package", () => {
    const { ok, violations } = checkBudgets({ report: { complete: true, packages: [] }, budgets: { gone: 3 } })
    assert.equal(ok, false)
    assert.equal(violations[0].kind, "stale-budget")
  })

  it("treats a missing or incomplete report as an error rather than an empty pass", () => {
    assert.equal(checkBudgets({ report: undefined, budgets: { a: 1 } }).ok, false)
    const { ok, violations } = checkBudgets({ report: { packages: [pkg("a", 0)] }, budgets: { a: 0 } })
    assert.equal(ok, false)
    assert.equal(violations[0].kind, "incomplete-report")
  })
})

describe("budgetsFromReport", () => {
  it("takes each package's count, sorted by name", () => {
    const budgets = budgetsFromReport({ complete: true, packages: [pkg("b", 2), pkg("a", 5)] })
    assert.deepEqual(Object.keys(budgets), ["a", "b"])
    assert.equal(budgets.a, 5)
    assert.equal(budgets.b, 2)
  })
})

describe("scripts/lint-budgets.json", () => {
  it("has an entry for every package that declares a lint script", () => {
    const budgets = JSON.parse(readFileSync("scripts/lint-budgets.json", "utf8")).budgets
    const names = lintablePackages().map((p) => p.name)
    assert.deepEqual(Object.keys(budgets).sort(), names.sort())
  })
})
