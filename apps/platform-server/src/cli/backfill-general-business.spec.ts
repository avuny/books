import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import type { PlatformAdmin } from "@avuny/db"
import type {
  BaBackfillReport,
  BaBackfillRollbackReport,
} from "@avuny/contracts/platform-admin"
import { fail, ok } from "@avuny/utils"
import {
  databaseIdentityLine,
  runBackfillCli,
  type BackfillCliDeps,
} from "./backfill-general-business.js"

/**
 * Issue #1867, unit layer: arguments and guards only, no database. The
 * service behind the deps is a fake that records every call, so each test can
 * assert the safety property that matters — a refused run never reaches the
 * service with `dryRun: false`.
 */

const admin = (status: PlatformAdmin["status"]): PlatformAdmin =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    email: "admin@example.com",
    name: "Admin",
    status,
  }) as unknown as PlatformAdmin

const backfillReport = (eligible: number): BaBackfillReport => ({
  dryRun: true,
  applicationKey: "general-business",
  versionId: "22222222-2222-4222-8222-222222222222",
  versionNumber: 1,
  eligibleOrganizationIds: Array.from(
    { length: eligible },
    (_, i) => `33333333-3333-4333-8333-${String(i).padStart(12, "0")}`
  ),
  assigned: 0,
  skippedWithAssignments: 1,
})

const rollbackReport = (removable: number): BaBackfillRollbackReport => ({
  dryRun: true,
  removableOrganizationIds: Array.from(
    { length: removable },
    (_, i) => `44444444-4444-4444-8444-${String(i).padStart(12, "0")}`
  ),
  removed: 0,
  keptModified: 0,
})

function makeDeps(overrides: Partial<BackfillCliDeps> = {}) {
  const stdout: string[] = []
  const stderr: string[] = []
  const deps: BackfillCliDeps = {
    databaseUrl:
      "postgres://operator:s3cret@db.internal.example:5432/avuny?sslmode=require",
    findAdmin: vi.fn(async () => admin("active")),
    backfill: vi.fn(async (_admin, input) =>
      ok({ data: { ...backfillReport(20), dryRun: input.dryRun, assigned: input.dryRun ? 0 : 20 } })
    ),
    rollback: vi.fn(async (_admin, input) =>
      ok({ data: { ...rollbackReport(2), dryRun: input.dryRun, removed: input.dryRun ? 0 : 2 } })
    ),
    log: (line) => stdout.push(line),
    errorLog: (line) => stderr.push(line),
    ...overrides,
  }
  return { deps, stdout, stderr }
}

const writeCalls = (deps: BackfillCliDeps) => [
  ...vi
    .mocked(deps.backfill)
    .mock.calls.filter(([, input]) => !input.dryRun),
  ...vi
    .mocked(deps.rollback)
    .mock.calls.filter(([, input]) => !input.dryRun),
]

describe("backfill-general-business CLI guards (unit)", () => {
  it("no flags is a dry run and passes dryRun: true", async () => {
    const { deps, stdout } = makeDeps()
    await expect(runBackfillCli([], deps)).resolves.toBe(0)
    expect(deps.backfill).toHaveBeenCalledTimes(1)
    expect(vi.mocked(deps.backfill).mock.calls[0]?.[1]).toMatchObject({
      dryRun: true,
    })
    expect(writeCalls(deps)).toEqual([])
    expect(stdout.join("\n")).toContain("eligible organisations: 20")
  })

  it("--apply alone exits 2 naming the missing confirmation", async () => {
    const { deps, stderr } = makeDeps()
    await expect(runBackfillCli(["--apply"], deps)).resolves.toBe(2)
    expect(stderr.join("\n")).toContain("--confirm-eligible")
    expect(deps.backfill).not.toHaveBeenCalled()
  })

  it("--apply --confirm-eligible 19 when the computed count is 20 exits 2 with both numbers and never writes", async () => {
    const { deps, stderr } = makeDeps()
    await expect(
      runBackfillCli(
        ["--apply", "--confirm-eligible", "19", "--admin-email", "admin@example.com"],
        deps
      )
    ).resolves.toBe(2)
    expect(stderr.join("\n")).toContain("19")
    expect(stderr.join("\n")).toContain("20")
    expect(writeCalls(deps)).toEqual([])
  })

  it("--apply --confirm-eligible 20 without --admin-email exits 2", async () => {
    const { deps, stderr } = makeDeps()
    await expect(
      runBackfillCli(["--apply", "--confirm-eligible", "20"], deps)
    ).resolves.toBe(2)
    expect(stderr.join("\n")).toContain("--admin-email")
    expect(deps.backfill).not.toHaveBeenCalled()
  })

  it.each(["invited", "disabled"] as const)(
    "an %s admin exits 2 and never writes",
    async (status) => {
      const { deps, stderr } = makeDeps({
        findAdmin: vi.fn(async () => admin(status)),
      })
      await expect(
        runBackfillCli(
          ["--apply", "--confirm-eligible", "20", "--admin-email", "admin@example.com"],
          deps
        )
      ).resolves.toBe(2)
      expect(stderr.join("\n")).toContain(status)
      expect(deps.backfill).not.toHaveBeenCalled()
    }
  )

  it("an unknown admin exits 2", async () => {
    const { deps } = makeDeps({ findAdmin: vi.fn(async () => null) })
    await expect(
      runBackfillCli(
        ["--apply", "--confirm-eligible", "20", "--admin-email", "nobody@example.com"],
        deps
      )
    ).resolves.toBe(2)
    expect(deps.backfill).not.toHaveBeenCalled()
  })

  it("--rollback --confirm-eligible 19 exits 2", async () => {
    const { deps, stderr } = makeDeps()
    await expect(
      runBackfillCli(["--rollback", "--confirm-eligible", "19"], deps)
    ).resolves.toBe(2)
    expect(stderr.join("\n")).toContain("--confirm-removable")
    expect(deps.rollback).not.toHaveBeenCalled()
  })

  it("--json prints one parseable document and nothing else on stdout", async () => {
    const { deps, stdout } = makeDeps()
    await expect(runBackfillCli(["--json"], deps)).resolves.toBe(0)
    expect(stdout).toHaveLength(1)
    expect(JSON.parse(stdout[0]!)).toMatchObject({
      dryRun: true,
      applicationKey: "general-business",
      assigned: 0,
    })
  })

  it("a matching confirmation and active admin applies exactly once", async () => {
    const { deps, stdout } = makeDeps()
    await expect(
      runBackfillCli(
        ["--apply", "--confirm-eligible", "20", "--admin-email", "Admin@Example.com"],
        deps
      )
    ).resolves.toBe(0)
    // The email is normalised before lookup; the write carries the real admin.
    expect(deps.findAdmin).toHaveBeenCalledWith("admin@example.com")
    expect(writeCalls(deps)).toHaveLength(1)
    expect(vi.mocked(deps.backfill).mock.calls[1]?.[0].id).toBe(admin("active").id)
    expect(stdout.join("\n")).toContain("assigned: 20")
  })

  it("rollback dry run reports removable and removes nothing", async () => {
    const { deps, stdout } = makeDeps()
    await expect(runBackfillCli(["--rollback"], deps)).resolves.toBe(0)
    expect(vi.mocked(deps.rollback).mock.calls[0]?.[1]).toMatchObject({
      dryRun: true,
    })
    expect(writeCalls(deps)).toEqual([])
    expect(stdout.join("\n")).toContain("removable organisations: 2")
  })

  it("rollback apply with a mismatched count exits 2 and never writes", async () => {
    const { deps, stderr } = makeDeps()
    await expect(
      runBackfillCli(
        ["--rollback", "--apply", "--confirm-removable", "1", "--admin-email", "admin@example.com"],
        deps
      )
    ).resolves.toBe(2)
    expect(stderr.join("\n")).toContain("1")
    expect(stderr.join("\n")).toContain("2")
    expect(writeCalls(deps)).toEqual([])
  })

  it("a service error exits 3 with the code and message", async () => {
    const { deps, stderr } = makeDeps({
      backfill: vi.fn(async () =>
        fail({
          error: "GENERAL_BUSINESS_NOT_PUBLISHED",
          msg: "The General Business application has no published version",
        })
      ),
    })
    await expect(runBackfillCli([], deps)).resolves.toBe(3)
    expect(stderr.join("\n")).toContain("GENERAL_BUSINESS_NOT_PUBLISHED")
  })

  it("unknown and contradictory flags exit 2 before any service call", async () => {
    for (const argv of [
      ["--frobnicate"],
      ["--confirm-eligible", "20"],
      ["--rollback", "--application-key", "general-business"],
      ["--organization", "not-a-uuid"],
      ["--apply", "--confirm-eligible", "twenty", "--admin-email", "admin@example.com"],
    ]) {
      const { deps } = makeDeps()
      await expect(runBackfillCli(argv, deps)).resolves.toBe(2)
      expect(deps.backfill).not.toHaveBeenCalled()
      expect(deps.rollback).not.toHaveBeenCalled()
    }
  })

  it("--organization is repeatable and limits the run", async () => {
    const { deps } = makeDeps()
    const org = "55555555-5555-4555-8555-555555555555"
    await expect(
      runBackfillCli(["--organization", org, "--organization", org], deps)
    ).resolves.toBe(0)
    expect(vi.mocked(deps.backfill).mock.calls[0]?.[1]).toMatchObject({
      organizationIds: [org, org],
    })
  })

  it("names the target database first, name only, in dry run and apply (#1926)", async () => {
    const dry = makeDeps()
    await expect(runBackfillCli([], dry.deps)).resolves.toBe(0)
    expect(dry.stdout[0]).toBe("database: avuny")

    const apply = makeDeps()
    await expect(
      runBackfillCli(
        ["--apply", "--confirm-eligible", "20", "--admin-email", "admin@example.com"],
        apply.deps
      )
    ).resolves.toBe(0)
    expect(apply.stdout[0]).toBe("database: avuny")

    const rollback = makeDeps()
    await expect(runBackfillCli(["--rollback"], rollback.deps)).resolves.toBe(0)
    expect(rollback.stdout[0]).toBe("database: avuny")
  })

  it("never prints the host, user, password or port from DATABASE_URL (#1926)", async () => {
    const { deps, stdout, stderr } = makeDeps()
    await expect(runBackfillCli([], deps)).resolves.toBe(0)
    const output = [...stdout, ...stderr].join("\n")
    expect(output).toContain("database: avuny")
    expect(output).not.toContain("db.internal.example")
    expect(output).not.toContain("operator")
    expect(output).not.toContain("s3cret")
    expect(output).not.toContain("5432")
    expect(output).not.toContain("postgres://")
  })

  it("says so explicitly when no database name can be read (#1926)", async () => {
    for (const databaseUrl of [
      "not a url",
      "postgres://operator:s3cret@db.internal.example:5432",
      "postgres://operator:s3cret@db.internal.example:5432/",
      "",
    ]) {
      expect(databaseIdentityLine(databaseUrl)).toBe(
        "database: could not read a database name from DATABASE_URL"
      )
      const { deps, stdout } = makeDeps({ databaseUrl })
      await expect(runBackfillCli([], deps)).resolves.toBe(0)
      expect(stdout[0]).toBe(
        "database: could not read a database name from DATABASE_URL"
      )
    }
  })

  it("decodes a percent-encoded database name and cannot forge lines (#1926)", () => {
    expect(
      databaseIdentityLine("postgres://u:p@host:5432/avuny%2Dprod")
    ).toBe("database: avuny-prod")
    expect(
      databaseIdentityLine("postgres://u:p@host:5432/avuny%0Aforged%3A%20line")
    ).toBe("database: avuny?forged: line")
  })

  it("--json keeps stdout to one document and puts the identity line on stderr (#1926)", async () => {
    const { deps, stdout, stderr } = makeDeps()
    await expect(runBackfillCli(["--json"], deps)).resolves.toBe(0)
    expect(stdout).toHaveLength(1)
    expect(JSON.parse(stdout[0]!)).toMatchObject({ dryRun: true })
    expect(stderr[0]).toBe("database: avuny")
  })

  it("names the database even when a guard refuses the run (#1926)", async () => {
    const { deps, stderr } = makeDeps()
    await expect(runBackfillCli(["--apply"], deps)).resolves.toBe(2)
    expect(stderr[0]).toBe("database: avuny")
    expect(deps.backfill).not.toHaveBeenCalled()
  })

  it("the Worker entry point does not import the CLI", () => {
    const index = readFileSync(new URL("../index.ts", import.meta.url), "utf8")
    expect(index).not.toContain("cli/backfill-general-business")
    expect(index).not.toContain("backfill-general-business")
  })
})
