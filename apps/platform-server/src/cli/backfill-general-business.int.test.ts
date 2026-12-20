import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray } from "@avuny/db"
import {
  businessApplicationVersions,
  businessApplications,
  currencies,
  organizationBusinessApplications,
  organizations,
  platformAdmins,
  platformAuditEvents,
  timezones,
  type PlatformAdmin,
} from "@avuny/db"
import { PLATFORM_AUDIT_ACTIONS } from "@avuny/contracts/platform-admin"
import { db } from "../api/db.js"
import {
  backfillGeneralBusiness,
  rollbackGeneralBusinessBackfill,
} from "../api/modules/platform-business-application/organization-backfill.service.js"
import {
  runBackfillCli,
  type BackfillCliDeps,
} from "./backfill-general-business.js"

/**
 * Issue #1867, integration layer: the CLI guard layer wired to the real
 * service and a real test database, modelled on
 * `organization-backfill.general-business.int.test.ts`. Every run is scoped
 * with `--organization` to this file's own organisations and a unique
 * `--application-key`, so it cannot touch rows other tests own. Nothing here
 * is a production run: that stays an owner-approved step (BA-OPEN-4).
 */
const ctx = { ipAddress: null, userAgent: null }
const tag = Date.now().toString(36)
const key = `cli-gb-${tag}`
const adminEmail = `cli-backfill-${tag}@avuny.dev`

let admin: PlatformAdmin
let appId = ""
let otherAppId = ""
let v1 = ""
/** a, b: empty. c: already assigned. d: soft-deleted. e: empty, scoped in later. */
let o: string[] = []

const rowsFor = (orgIds: string[]) =>
  db
    .select()
    .from(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, orgIds))

const auditCountForAdmin = async () =>
  (
    await db
      .select({ id: platformAuditEvents.id })
      .from(platformAuditEvents)
      .where(eq(platformAuditEvents.adminId, admin.id))
  ).length

function makeDeps() {
  const stdout: string[] = []
  const stderr: string[] = []
  const deps: BackfillCliDeps = {
    databaseUrl: process.env.DATABASE_URL ?? "",
    findAdmin: async (email) => {
      const [found] = await db
        .select()
        .from(platformAdmins)
        .where(eq(platformAdmins.email, email))
      return found ?? null
    },
    backfill: (a, input) => backfillGeneralBusiness(db, a, input, ctx),
    rollback: (a, input) => rollbackGeneralBusinessBackfill(db, a, input, ctx),
    log: (line) => stdout.push(line),
    errorLog: (line) => stderr.push(line),
  }
  return { deps, stdout, stderr }
}

const scopeArgs = (orgIds: string[]) =>
  orgIds.flatMap((id) => ["--organization", id])

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()

  const made = await db
    .insert(organizations)
    .values(
      ["a", "b", "c", "d", "e"].map((s) => ({
        code: `clibf${s}${tag}`,
        name: `CLI Backfill ${s} ${tag}`,
        defaultCurrency: "EGP",
        timezone: "UTC",
      }))
    )
    .returning()
  o = made.map((m) => m.id)
  // d is soft-deleted: never eligible, whatever the scope says.
  await db
    .update(organizations)
    .set({ deletedAt: new Date() })
    .where(eq(organizations.id, o[3]!))

  const [a] = await db
    .insert(platformAdmins)
    .values({
      email: adminEmail,
      name: "CLI Backfill Admin",
      passwordHash: "x",
      status: "active",
      totpSecretEnc: "x",
      totpEnabledAt: new Date(),
    })
    .returning()
  admin = a!

  const makeApp = async (k: string) =>
    (
      await db
        .insert(businessApplications)
        .values({
          key: k,
          labelEn: k,
          labelAr: k,
          descriptionEn: k,
          descriptionAr: k,
          icon: "app",
        })
        .returning()
    )[0]!.id
  appId = await makeApp(key)
  otherAppId = await makeApp(`cli-other-${tag}`)
  const [version] = await db
    .insert(businessApplicationVersions)
    .values({ applicationId: appId, status: "published", versionNumber: 1 })
    .returning()
  v1 = version!.id
  const [otherVersion] = await db
    .insert(businessApplicationVersions)
    .values({ applicationId: otherAppId, status: "published", versionNumber: 1 })
    .returning()

  // c already has an assignment; the backfill must skip it, rollback leave it.
  await db.insert(organizationBusinessApplications).values({
    organizationId: o[2]!,
    applicationId: otherAppId,
    pinnedVersionId: otherVersion!.id,
    status: "active",
    isPrimary: true,
    source: "admin",
    assignedBy: admin.id,
  })
})

afterAll(async () => {
  await db
    .delete(organizationBusinessApplications)
    .where(inArray(organizationBusinessApplications.organizationId, o))
  await db.delete(organizations).where(inArray(organizations.id, o))
  await db
    .delete(businessApplications)
    .where(inArray(businessApplications.id, [appId, otherAppId]))
})

describe("backfill-general-business CLI (integration)", () => {
  it("dry run: eligible 2, assigned 0, skipped 1, and no rows written", async () => {
    const assignmentsBefore = await rowsFor(o)
    const auditsBefore = await auditCountForAdmin()
    const { deps, stdout } = makeDeps()
    const code = await runBackfillCli(
      ["--application-key", key, "--json", ...scopeArgs([o[0]!, o[1]!, o[2]!, o[3]!])],
      deps
    )
    expect(code).toBe(0)
    expect(stdout).toHaveLength(1)
    const report = JSON.parse(stdout[0]!)
    expect(report.dryRun).toBe(true)
    expect([...report.eligibleOrganizationIds].sort()).toEqual(
      [o[0]!, o[1]!].sort()
    )
    expect(report.assigned).toBe(0)
    expect(report.skippedWithAssignments).toBe(1)
    // The soft-deleted organisation is not eligible and not counted.
    expect(report.eligibleOrganizationIds).not.toContain(o[3])
    expect(await rowsFor(o)).toHaveLength(assignmentsBefore.length)
    expect(await auditCountForAdmin()).toBe(auditsBefore)
  })

  it("--organization limits the run to the named organisations", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runBackfillCli(
      ["--application-key", key, "--json", ...scopeArgs([o[0]!])],
      deps
    )
    expect(code).toBe(0)
    const report = JSON.parse(stdout[0]!)
    expect(report.eligibleOrganizationIds).toEqual([o[0]])
    expect(report.skippedWithAssignments).toBe(0)
  })

  it("apply with the matching count assigns 2 with audit rows", async () => {
    const { deps, stdout } = makeDeps()
    const code = await runBackfillCli(
      [
        "--application-key",
        key,
        "--apply",
        "--confirm-eligible",
        "2",
        "--admin-email",
        adminEmail,
        "--json",
        ...scopeArgs([o[0]!, o[1]!, o[2]!, o[3]!]),
      ],
      deps
    )
    expect(code).toBe(0)
    const report = JSON.parse(stdout[0]!)
    expect(report.assigned).toBe(2)

    const rows = await rowsFor([o[0]!, o[1]!])
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.applicationId).toBe(appId)
      expect(row.pinnedVersionId).toBe(v1)
      expect(row.source).toBe("backfill")
      expect(row.isPrimary).toBe(true)
      expect(row.assignedBy).toBe(admin.id)
    }
    const audits = await db
      .select()
      .from(platformAuditEvents)
      .where(
        and(
          eq(
            platformAuditEvents.action,
            PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILLED
          ),
          inArray(
            platformAuditEvents.resourceId,
            rows.map((r) => r.id)
          )
        )
      )
    expect(audits).toHaveLength(2)
    expect(audits.every((a) => a.adminId === admin.id)).toBe(true)
  })

  it("a second apply is eligible 0 and the previous number exits 2", async () => {
    const { deps, stderr } = makeDeps()
    const code = await runBackfillCli(
      [
        "--application-key",
        key,
        "--apply",
        "--confirm-eligible",
        "2",
        "--admin-email",
        adminEmail,
        ...scopeArgs([o[0]!, o[1]!, o[2]!, o[3]!]),
      ],
      deps
    )
    expect(code).toBe(2)
    expect(stderr.join("\n")).toContain("2")
    expect(stderr.join("\n")).toContain("0")
    expect(await rowsFor([o[0]!, o[1]!])).toHaveLength(2)
  })

  it("rollback dry run reports removable and removes nothing; apply keeps a re-pinned row", async () => {
    // Backfill e as well, so three backfill rows exist: a, b, e.
    const seed = makeDeps()
    expect(
      await runBackfillCli(
        [
          "--application-key",
          key,
          "--apply",
          "--confirm-eligible",
          "1",
          "--admin-email",
          adminEmail,
          ...scopeArgs([o[4]!]),
        ],
        seed.deps
      )
    ).toBe(0)

    const dry = makeDeps()
    expect(
      await runBackfillCli(
        ["--rollback", "--json", ...scopeArgs([o[0]!, o[1]!, o[4]!])],
        dry.deps
      )
    ).toBe(0)
    const dryReport = JSON.parse(dry.stdout[0]!)
    expect([...dryReport.removableOrganizationIds].sort()).toEqual(
      [o[0]!, o[1]!, o[4]!].sort()
    )
    expect(dryReport.removed).toBe(0)
    expect(await rowsFor([o[0]!, o[1]!, o[4]!])).toHaveLength(3)

    // An admin re-pins e's row: rollback must keep it and count it.
    await db
      .update(organizationBusinessApplications)
      .set({ previousPinnedVersionId: v1 })
      .where(eq(organizationBusinessApplications.organizationId, o[4]!))

    const apply = makeDeps()
    expect(
      await runBackfillCli(
        [
          "--rollback",
          "--apply",
          "--confirm-removable",
          "2",
          "--admin-email",
          adminEmail,
          "--json",
          ...scopeArgs([o[0]!, o[1]!, o[4]!]),
        ],
        apply.deps
      )
    ).toBe(0)
    const report = JSON.parse(apply.stdout[0]!)
    expect(report.removed).toBe(2)
    expect(report.keptModified).toBe(1)
    expect(await rowsFor([o[0]!, o[1]!])).toEqual([])
    expect(await rowsFor([o[4]!])).toHaveLength(1)
    // c's pre-existing assignment was never touched.
    const kept = await rowsFor([o[2]!])
    expect(kept).toHaveLength(1)
    expect(kept[0]?.source).toBe("admin")
  })

  it("no published version exits 3 with the service code and zero writes", async () => {
    const assignmentsBefore = await rowsFor(o)
    const auditsBefore = await auditCountForAdmin()
    const { deps, stderr } = makeDeps()
    const code = await runBackfillCli(
      [
        "--application-key",
        `cli-unpublished-${tag}`,
        ...scopeArgs([o[0]!, o[1]!]),
      ],
      deps
    )
    expect(code).toBe(3)
    expect(stderr.join("\n")).toContain("GENERAL_BUSINESS_NOT_PUBLISHED")
    expect(await rowsFor(o)).toHaveLength(assignmentsBefore.length)
    expect(await auditCountForAdmin()).toBe(auditsBefore)
  })
})
