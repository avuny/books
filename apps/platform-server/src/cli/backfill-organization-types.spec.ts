import { describe, expect, it, vi } from "vitest"
import type { PlatformAdmin } from "@avuny/db"
import type { BaTypeFillReport } from "@avuny/contracts/platform-admin"
import { fail, ok } from "@avuny/utils"
import {
  parseTypeFillArgs,
  runTypeFillCli,
  type TypeFillCliDeps,
} from "./backfill-organization-types.js"

/**
 * Issue #2022, unit layer: arguments and guards only, no database. The service behind the deps is
 * a fake that records every call, so each test can assert the property that matters - a refused
 * run never reaches the service with `dryRun: false`.
 */

const admin = (status: PlatformAdmin["status"]): PlatformAdmin =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    email: "admin@example.com",
    name: "Admin",
    status,
  }) as unknown as PlatformAdmin

const report = (eligible: number, dryRun: boolean): BaTypeFillReport => ({
  dryRun,
  eligibleOrganizationIds: Array.from(
    { length: eligible },
    (_, i) => `33333333-3333-4333-8333-${String(i).padStart(12, "0")}`
  ),
  filled: dryRun ? 0 : eligible,
  skippedNoAssignment: 0,
  skippedApplicationUntyped: 0,
  skippedAmbiguous: 0,
})

function makeDeps(overrides: Partial<TypeFillCliDeps> = {}) {
  const stdout: string[] = []
  const stderr: string[] = []
  const deps: TypeFillCliDeps = {
    databaseUrl:
      "postgres://operator:s3cret@db.internal.example:5432/avuny?sslmode=require",
    findAdmin: vi.fn(async () => admin("active")),
    fill: vi.fn(async (_admin, input) =>
      ok({ data: report(2, input.dryRun) })
    ),
    log: (line) => stdout.push(line),
    errorLog: (line) => stderr.push(line),
    ...overrides,
  }
  return { deps, stdout, stderr }
}

describe("backfill:organization-types arguments", () => {
  it("accepts a bare dry run", () => {
    expect(parseTypeFillArgs([])).toEqual({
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
    const parsed = parseTypeFillArgs(["--rollback"])
    expect(parsed.ok).toBe(false)
  })

  it("refuses a non-numeric confirmation", () => {
    const parsed = parseTypeFillArgs([
      "--apply",
      "--confirm-eligible",
      "two",
    ])
    expect(parsed.ok).toBe(false)
  })

  it("refuses an organization that is not a UUID", () => {
    const parsed = parseTypeFillArgs(["--organization", "org-1"])
    expect(parsed.ok).toBe(false)
  })
})

describe("backfill:organization-types guards", () => {
  it("prints the database identity line and writes nothing on a dry run", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runTypeFillCli([], deps)
    expect(code).toBe(0)
    expect(stdout[0]).toBe("database: avuny")
    expect(stdout.join("\n")).toContain("dry run (nothing written)")
    const calls = vi.mocked(deps.fill).mock.calls
    expect(calls).toHaveLength(1)
    expect(calls[0]![1]).toMatchObject({ dryRun: true })
  })

  it("refuses --apply without a confirmation and never reaches the write path", async () => {
    const { deps, stderr } = makeDeps()
    const code = await runTypeFillCli(
      ["--apply", "--admin-email", "admin@example.com"],
      deps
    )
    expect(code).toBe(2)
    expect(stderr.join("\n")).toContain("--confirm-eligible")
    expect(vi.mocked(deps.fill)).not.toHaveBeenCalled()
  })

  it("refuses --apply without an admin", async () => {
    const { deps } = makeDeps()
    const code = await runTypeFillCli(
      ["--apply", "--confirm-eligible", "2"],
      deps
    )
    expect(code).toBe(2)
    expect(vi.mocked(deps.fill)).not.toHaveBeenCalled()
  })

  it("refuses a confirmation that does not match this invocation's eligible set", async () => {
    const { deps, stderr } = makeDeps()
    const code = await runTypeFillCli(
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
    const calls = vi.mocked(deps.fill).mock.calls
    expect(calls).toHaveLength(1)
    expect(calls[0]![1]).toMatchObject({ dryRun: true })
  })

  it("refuses an admin who is not active", async () => {
    const { deps } = makeDeps({
      findAdmin: vi.fn(async () => admin("disabled")),
    })
    const code = await runTypeFillCli(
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
    expect(vi.mocked(deps.fill)).not.toHaveBeenCalled()
  })

  it("applies when the confirmation matches, after a dry run of the same command", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runTypeFillCli(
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
    const calls = vi.mocked(deps.fill).mock.calls
    expect(calls.map((c) => c[1]?.dryRun)).toEqual([true, false])
    expect(stdout.join("\n")).toContain("filled: 2")
  })

  it("keeps stdout to one JSON document under --json", async () => {
    const { deps, stdout, stderr } = makeDeps()
    const code = await runTypeFillCli(["--json"], deps)
    expect(code).toBe(0)
    expect(stdout).toHaveLength(1)
    expect(JSON.parse(stdout[0]!)).toMatchObject({ dryRun: true })
    expect(stderr[0]).toBe("database: avuny")
  })

  it("returns 3 and prints the error when the service refuses", async () => {
    const { deps, stderr } = makeDeps({
      fill: vi.fn(async () =>
        fail({ error: "SOMETHING" as never, msg: "the service refused" })
      ),
    })
    const code = await runTypeFillCli([], deps)
    expect(code).toBe(3)
    expect(stderr.join("\n")).toContain("the service refused")
  })
})
