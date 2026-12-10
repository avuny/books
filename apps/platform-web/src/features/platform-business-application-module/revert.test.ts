import { describe, expect, it } from "vitest"

import { revertCandidates, revertState } from "./revert"

const published = { status: "published" as const, versionNumber: 2 }
const draft = { status: "draft" as const, versionNumber: null }
const retired = { status: "retired" as const, versionNumber: 1 }

describe("revertState", () => {
  it("allows a revert from a published version when no draft is open", () => {
    expect(revertState(published, { draftOpen: false, canRevert: true })).toEqual(
      { allowed: true, reasonKey: null }
    )
  })

  it("refuses while a draft is open, which is the server's DRAFT_EXISTS", () => {
    expect(revertState(published, { draftOpen: true, canRevert: true })).toEqual(
      {
        allowed: false,
        reasonKey: "businessApplications.versions.revertBlockedByDraft",
      }
    )
  })

  it("refuses a draft or retired source, which is REVERT_SOURCE_NOT_PUBLISHED", () => {
    for (const version of [draft, retired]) {
      expect(
        revertState(version, { draftOpen: false, canRevert: true })
      ).toEqual({
        allowed: false,
        reasonKey: "businessApplications.versions.revertNeedsPublished",
      })
    }
  })

  it("refuses without the permission, ahead of the other rules", () => {
    expect(revertState(published, { draftOpen: true, canRevert: false })).toEqual(
      {
        allowed: false,
        reasonKey: "businessApplications.versions.revertNeedsPermission",
      }
    )
  })
})

describe("revertCandidates", () => {
  it("keeps only published versions, newest first", () => {
    const versions = [
      { id: "a", status: "published" as const, versionNumber: 1 },
      { id: "b", status: "draft" as const, versionNumber: null },
      { id: "c", status: "published" as const, versionNumber: 3 },
      { id: "d", status: "retired" as const, versionNumber: 2 },
    ]
    expect(revertCandidates(versions).map((v) => v.id)).toEqual(["c", "a"])
  })
})
