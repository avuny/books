import { describe, expect, it, vi } from "vitest"
import type { PlatformAdmin } from "@avuny/db"
import type { HrDepartmentNameTranslationsBackfillReport } from "@avuny/contracts/platform-admin"
import { ok } from "@avuny/utils"
import {
  parseHrDepartmentBackfillArgs,
  runHrDepartmentBackfillCli,
  type HrDepartmentBackfillCliDeps,
} from "./backfill-hr-department-name-translations.js"

/**
 * Issue #2063, unit layer: arguments and guards only, no database. The
 * service behind the deps is a fake that records every call, so each test can
 * assert the property that matters - a refused run never reaches the service
 * with `dryRun: false`.
 */

const admin = (status: PlatformAdmin["status"]): PlatformAdmin =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    email: "admin@example.com",
    name: "Admin",
    status,
  }) as unknown as PlatformAdmin

const report = (
  eligible: number,
  dryRun: boolean
): HrDepartmentNameTranslationsBackfillReport => {
  const ids = Array.from(
    { length: eligible },
    (_, i) => `33333333-3333-4333-8333-${String(i).padStart(12, "0")}`
  )
  return {
    dryRun,
    considered: eligible + 3,
    eligibleDepartmentIds: ids,
    filledDepartmentIds: dryRun ? [] : ids,
    skippedAlreadyHasArabic: 1,
    skippedTranslationsPopulated: 1,
    skippedNoArabicName: 1,
  }
}

function makeDeps(overrides: Partial<HrDepartmentBackfillCliDeps> = {}) {
  const stdout: string[] = []
  const stderr: string[] = []
  const deps: HrDepartmentBackfillCliDeps = {
    databaseUrl:
      "postgres://operator:s3cret@db.internal.example:5432/avuny?sslmode=require",
    findAdmin: vi.fn(async () => admin("active")),
    backfill: vi.fn(async (_admin, input) =>
      ok({ data: report(2, input.dryRun) })
    ),
    log: (line) => stdout.push(line),
    errorLog: (line) => stderr.push(line),
    ...overrides,
  }
  return { deps, stdout, stderr }
}

describe("backfill:hr-department-name-translations arguments", () => {
  it("accepts a bare dry run", () => {
    expect(parseHrDepartmentBackfillArgs([])).toEqual({
      ok: true,
      options: {
        apply: false,
        json: false,
        confirmEligible: null,
        adminEmail: null,
        organizationIds: [],
      },
    })
  })

  it("refuses an unknown flag rather than ignoring it", () => {
    const parsed = parseHrDepartmentBackfillArgs(["--rollback"])
    expect(parsed.ok).toBe(false)
  })

  it("refuses a non-numeric confirmation", () => {
    const parsed = parseHrDepartmentBackfillArgs([
      "--apply",
      "--confirm-eligible",
      "two",
    ])
    expect(parsed.ok).toBe(false)
  })

  it("refuses an organization that is not a UUID", () => {
    const parsed = parseHrDepartmentBackfillArgs(["--organization", "org-1"])
    expect(parsed.ok).toBe(false)
  })
})

describe("backfill:hr-department-name-translations guards", () => {
  it("prints the database identity line and writes nothing on a dry run", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runHrDepartmentBackfillCli([], deps)
    expect(code).toBe(0)
    expect(stdout[0]).toBe("database: avuny")
    expect(stdout.join("\n")).toContain("dry run (nothing written)")
    expect(stdout.join("\n")).toContain("considered: 5")
    expect(stdout.join("\n")).toContain("eligible departments: 2")
    const calls = vi.mocked(deps.backfill).mock.calls
    expect(calls).toHaveLength(1)
    expect(calls[0]![1]).toMatchObject({ dryRun: true })
  })

  it("refuses --apply without a confirmation and never reaches the write path", async () => {
    const { deps, stderr } = makeDeps()
    const code = await runHrDepartmentBackfillCli(
      ["--apply", "--admin-email", "admin@example.com"],
      deps
    )
    expect(code).toBe(2)
    expect(stderr.join("\n")).toContain("--confirm-eligible")
    expect(vi.mocked(deps.backfill)).not.toHaveBeenCalled()
  })

  it("refuses --apply without an admin", async () => {
    const { deps } = makeDeps()
    const code = await runHrDepartmentBackfillCli(
      ["--apply", "--confirm-eligible", "2"],
      deps
    )
    expect(code).toBe(2)
    expect(vi.mocked(deps.backfill)).not.toHaveBeenCalled()
  })

  it("refuses a confirmation that does not match this invocation's eligible set", async () => {
    const { deps, stderr } = makeDeps()
    const code = await runHrDepartmentBackfillCli(
      [
        "--apply",
        "--confirm-eligible",
        "3",
        "--admin-email",
        "admin@example.com",
      ],
      deps
    )
    expect(code).toBe(2)
    expect(stderr.join("\n")).toContain("does not match the 2 eligible")
    const calls = vi.mocked(deps.backfill).mock.calls
    expect(calls).toHaveLength(1)
    expect(calls[0]![1]).toMatchObject({ dryRun: true })
  })

  it("refuses an admin who is not active", async () => {
    const { deps } = makeDeps({
      findAdmin: vi.fn(async () => admin("disabled")),
    })
    const code = await runHrDepartmentBackfillCli(
      [
        "--apply",
        "--confirm-eligible",
        "2",
        "--admin-email",
        "admin@example.com",
      ],
      deps
    )
    expect(code).toBe(2)
    expect(vi.mocked(deps.backfill)).not.toHaveBeenCalled()
  })

  it("applies when the confirmation matches, after a dry run of the same command", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runHrDepartmentBackfillCli(
      [
        "--apply",
        "--confirm-eligible",
        "2",
        "--admin-email",
        "admin@example.com",
      ],
      deps
    )
    expect(code).toBe(0)
    const calls = vi.mocked(deps.backfill).mock.calls
    expect(calls.map((c) => c[1]?.dryRun)).toEqual([true, false])
    expect(stdout.join("\n")).toContain("filled: 2")
  })

  it("keeps stdout to one JSON document under --json", async () => {
    const { deps, stdout, stderr } = makeDeps()
    const code = await runHrDepartmentBackfillCli(["--json"], deps)
    expect(code).toBe(0)
    expect(stdout).toHaveLength(1)
    expect(JSON.parse(stdout[0]!)).toMatchObject({ dryRun: true })
    expect(stderr[0]).toBe("database: avuny")
  })
})
