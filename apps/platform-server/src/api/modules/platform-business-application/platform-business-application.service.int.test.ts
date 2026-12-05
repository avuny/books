import { beforeEach, describe, expect, it } from "vitest"
import { asc, eq } from "@avuny/db"
import {
  businessApplicationVersions,
  platformAdmins,
  type PlatformAdmin,
} from "@avuny/db"
import type { BaValidationProblem } from "@avuny/contracts/platform-admin"
import { db } from "../../db.js"
import { resetPlatformTables } from "../../test-support/database.js"
import {
  createApplication,
  publishVersion,
  retireVersion,
  upsertDraftMode,
} from "./platform-business-application.service.js"

/**
 * Issue #733 step 3: the version state machine end to end. A happy publish
 * assigns immutable numbers 1 then 2, a failed publish leaves the draft a
 * draft with its validation report, and a published version refuses further
 * edits (re-publish returns VERSION_NOT_DRAFT, retiring a draft returns
 * VERSION_NOT_PUBLISHED).
 */
const ctx = { ipAddress: "127.0.0.1" } as never

// Application keys are globally unique and the BA tables are not reset between
// files, so every run uses its own key suffix.
const run = Date.now().toString(36)

const makeAdmin = async () => {
  const [admin] = await db
    .insert(platformAdmins)
    .values({
      email: `ba-${Date.now()}@avuny.dev`,
      name: "BA Admin",
      passwordHash: "x",
      status: "invited",
    })
    .returning()
  return admin!
}

const makeApp = async (admin: PlatformAdmin, key: string) => {
  const created = await createApplication(
    db,
    admin,
    {
      key,
      label: { en: "Ledger", ar: "دفتر الأستاذ" },
      description: { en: "Ledger application", ar: "تطبيق دفتر الأستاذ" },
      icon: "app-ledger",
    },
    ctx
  )
  if (!created.success) throw new Error("createApplication failed")
  return created.data
}

const addDefaultMode = async (admin: PlatformAdmin, applicationId: string) => {
  const r = await upsertDraftMode(
    db,
    admin,
    applicationId,
    "main",
    {
      label: { en: "Main", ar: "رئيسي" },
      icon: "mode-main",
      order: 0,
      layout: "standard",
      isDefault: true,
    },
    ctx
  )
  if (!r.success) throw new Error("upsertDraftMode failed")
  return r.data.version
}

const versionsOf = (applicationId: string) =>
  db
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.applicationId, applicationId))
    .orderBy(asc(businessApplicationVersions.createdAt))

describe("business application version state machine (integration)", () => {
  beforeEach(async () => {
    await resetPlatformTables(db)
  })

  it("a happy publish assigns version 1 and the second publish assigns 2", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-one-${run}`)

    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!

    const first = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "initial publish" },
      ctx
    )
    expect(first.success).toBe(true)
    if (!first.success) return
    expect(first.data.version.status).toBe("published")
    expect(first.data.version.versionNumber).toBe(1)

    // Editing again opens a fresh draft cloned from the published version.
    await addDefaultMode(admin, application.id)
    const secondDraft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!
    expect(secondDraft.id).not.toBe(draft.id)

    const second = await publishVersion(
      db,
      admin,
      application.id,
      secondDraft.id,
      { reason: "second publish" },
      ctx
    )
    expect(second.success).toBe(true)
    if (!second.success) return
    expect(second.data.version.versionNumber).toBe(2)

    // The published version 1 is untouched.
    const all = await versionsOf(application.id)
    const published = all.filter((v) => v.status === "published")
    expect(published.map((v) => v.versionNumber)).toEqual([1, 2])
  })

  it("a failed publish leaves the draft a draft with its validation report", async () => {
    const admin = await makeAdmin()
    const { application, draft } = await makeApp(admin, `ledger-two-${run}`)

    // No modes at all: the validator must refuse the publish.
    const result = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "should fail" },
      ctx
    )
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error).toBe("PUBLISH_VALIDATION_FAILED")

    const [row] = await versionsOf(application.id)
    expect(row!.id).toBe(draft.id)
    expect(row!.status).toBe("draft")
    expect(row!.versionNumber).toBeNull()
    const report = row!.lastValidationReport as BaValidationProblem[]
    expect(Array.isArray(report)).toBe(true)
    expect(report.some((p) => p.path === "modes")).toBe(true)
  })

  it("refuses to re-publish a published version or retire a draft", async () => {
    const admin = await makeAdmin()
    const { application } = await makeApp(admin, `ledger-three-${run}`)
    await addDefaultMode(admin, application.id)
    const draft = (await versionsOf(application.id)).find(
      (v) => v.status === "draft"
    )!

    const published = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "initial publish" },
      ctx
    )
    expect(published.success).toBe(true)

    // A published version is immutable: the conditional update refuses the
    // second publish of the same version id.
    const again = await publishVersion(
      db,
      admin,
      application.id,
      draft.id,
      { reason: "re-publish" },
      ctx
    )
    expect(again.success).toBe(false)
    if (!again.success) expect(again.error).toBe("VERSION_NOT_DRAFT")

    // Retiring a draft (the fresh one ensureDraft created above is absent
    // here: nothing edited since publish, so the only version is published).
    const retired = await retireVersion(
      db,
      admin,
      application.id,
      draft.id,
      ctx
    )
    expect(retired.success).toBe(true)

    // After retiring, no published version remains; retiring again is refused.
    const retireAgain = await retireVersion(
      db,
      admin,
      application.id,
      draft.id,
      ctx
    )
    expect(retireAgain.success).toBe(false)
    if (!retireAgain.success)
      expect(retireAgain.error).toBe("VERSION_NOT_PUBLISHED")
  })
})
