import { describe, expect, it } from "vitest"

import {
  appTypeChangeState,
  assignmentActionState,
  resolvedAppTypeName,
  resolvedApplicationLabel,
  appTypeErrorKey,
  assignmentSourceKey,
  assignmentStatusKey,
  hasActiveAssignment,
  latestPublishedVersionId,
  partitionApplications,
  partitionAssignments,
  primaryAssignedApplicationId,
  type ApplicationOption,
  type AssignmentListItem,
} from "./app-type-picker"

const app = (id: string, appTypeId: string | null): ApplicationOption => ({
  id,
  key: id,
  label: { en: id, ar: id },
  appTypeId,
})

describe("partitionApplications", () => {
  it("offers only same-type applications and says why the others are absent", () => {
    const { offered, excluded } = partitionApplications("erp", [
      app("general-business", "erp"),
      app("gym-app", "gym"),
      app("legacy", null),
    ])
    expect(offered.map((a) => a.id)).toEqual(["general-business"])
    expect(excluded).toEqual([
      { application: app("gym-app", "gym"), reason: "otherType" },
      { application: app("legacy", null), reason: "unclassifiedApplication" },
    ])
  })

  it("offers everything to an unclassified organisation", () => {
    const { offered, excluded } = partitionApplications(null, [
      app("general-business", "erp"),
      app("legacy", null),
    ])
    expect(offered).toHaveLength(2)
    expect(excluded).toEqual([])
  })

  it("an app type with no applications offers none and excludes with reasons", () => {
    const { offered, excluded } = partitionApplications("dental", [
      app("general-business", "erp"),
    ])
    expect(offered).toEqual([])
    expect(excluded[0]?.reason).toBe("otherType")
  })
})

describe("appTypeChangeState", () => {
  it("allows setting a type on an unassigned organisation", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: null,
        nextAppTypeId: "erp",
        hasApplicationAssignment: false,
        canUpdate: true,
      })
    ).toEqual({ allowed: true, reasonKey: null })
  })

  it("refuses changing the type while an application is assigned", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: "gym",
        hasApplicationAssignment: true,
        canUpdate: true,
      })
    ).toEqual({
      allowed: false,
      reasonKey: "organizations.appType.changeUndefined",
    })
  })

  it("refuses clearing the type while an application is assigned", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: null,
        hasApplicationAssignment: true,
        canUpdate: true,
      }).allowed
    ).toBe(false)
  })

  it("re-selecting the current type is a no-op, permission still gates", () => {
    expect(
      appTypeChangeState({
        currentAppTypeId: "erp",
        nextAppTypeId: "erp",
        hasApplicationAssignment: true,
        canUpdate: true,
      }).allowed
    ).toBe(true)
    expect(
      appTypeChangeState({
        currentAppTypeId: null,
        nextAppTypeId: "erp",
        hasApplicationAssignment: false,
        canUpdate: false,
      })
    ).toEqual({
      allowed: false,
      reasonKey: "organizations.appType.changeNeedsPermission",
    })
  })
})

describe("appTypeErrorKey", () => {
  it("maps the server refusal codes to words", () => {
    expect(appTypeErrorKey("ORGANIZATION_TYPE_CHANGE_UNDEFINED")).toBe(
      "organizations.appType.changeUndefined"
    )
    expect(appTypeErrorKey("APPLICATION_TYPE_MISMATCH")).toBe(
      "organizations.appType.applicationMismatch"
    )
    expect(appTypeErrorKey("SOMETHING_ELSE")).toBe(
      "organizations.appType.failed"
    )
    expect(appTypeErrorKey(null)).toBe("organizations.appType.failed")
  })
})

describe("assignment summaries", () => {
  const assignments = [
    { applicationId: "old", status: "removed", isPrimary: true },
    { applicationId: "second", status: "active", isPrimary: false },
    { applicationId: "main", status: "active", isPrimary: true },
  ]

  it("counts only active assignments for the type-change guard", () => {
    expect(hasActiveAssignment(assignments)).toBe(true)
    expect(hasActiveAssignment([assignments[0]!])).toBe(false)
    expect(hasActiveAssignment([])).toBe(false)
  })

  it("names the primary active application, ignoring removed history", () => {
    expect(primaryAssignedApplicationId(assignments)).toBe("main")
    expect(primaryAssignedApplicationId([assignments[1]!])).toBe("second")
    expect(primaryAssignedApplicationId([assignments[0]!])).toBeNull()
  })
})

describe("latestPublishedVersionId", () => {
  it("pins the highest published version, never a draft or retired one", () => {
    expect(
      latestPublishedVersionId([
        { id: "v1", status: "published", versionNumber: 1 },
        { id: "v3-draft", status: "draft", versionNumber: null },
        { id: "v2", status: "published", versionNumber: 2 },
        { id: "v9-retired", status: "retired", versionNumber: 9 },
      ])
    ).toBe("v2")
  })

  it("is null when nothing is published yet", () => {
    expect(
      latestPublishedVersionId([
        { id: "draft", status: "draft", versionNumber: null },
      ])
    ).toBeNull()
    expect(latestPublishedVersionId([])).toBeNull()
  })

  it("maps the unpublished refusal to words", () => {
    expect(appTypeErrorKey("VERSION_NOT_PUBLISHED")).toBe(
      "organizations.appType.noPublishedVersion"
    )
  })
})

describe("resolved catalog labels (#2073)", () => {
  const type = {
    id: "erp",
    key: "erp",
    name: { en: "ERP", ar: "تخطيط" },
    nameTranslations: { ar: "تخطيط موارد المؤسسات" },
    isActive: true,
  }

  it("resolves en from the base and ar/ar-EG from the map", () => {
    expect(resolvedAppTypeName(type, "en")).toBe("ERP")
    expect(resolvedAppTypeName(type, "ar")).toBe("تخطيط موارد المؤسسات")
    expect(resolvedAppTypeName(type, "ar-EG")).toBe("تخطيط موارد المؤسسات")
  })

  it("falls back to the legacy Arabic when the map is absent", () => {
    const legacy = { ...type, nameTranslations: undefined }
    expect(resolvedAppTypeName(legacy, "ar")).toBe("تخطيط")
    expect(
      resolvedApplicationLabel(
        {
          id: "a",
          key: "a",
          label: { en: "App", ar: "تطبيق" },
          appTypeId: null,
        },
        "ar"
      )
    ).toBe("تطبيق")
  })
})

describe("partitionAssignments (#989 slice 1)", () => {
  const assignment = (
    overrides: Partial<AssignmentListItem> & { id: string }
  ): AssignmentListItem => ({
    applicationId: overrides.id,
    applicationKey: overrides.id,
    pinnedVersionNumber: 1,
    status: "active",
    isPrimary: false,
    source: "admin",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  })

  it("orders current primary-first then by key, removed as history newest first", () => {
    const input = [
      assignment({ id: "zeta" }),
      assignment({
        id: "old-removed",
        status: "removed",
        updatedAt: "2026-11-01T00:00:00.000Z",
      }),
      assignment({ id: "main", isPrimary: true }),
      assignment({ id: "alpha" }),
      assignment({
        id: "new-removed",
        status: "removed",
        isPrimary: true,
        updatedAt: "2026-12-20T00:00:00.000Z",
      }),
    ]
    const { current, history } = partitionAssignments(input)
    expect(current.map((a) => a.id)).toEqual(["main", "alpha", "zeta"])
    expect(history.map((a) => a.id)).toEqual(["new-removed", "old-removed"])
    // Pure: input order untouched.
    expect(input.map((a) => a.id)).toEqual([
      "zeta",
      "old-removed",
      "main",
      "alpha",
      "new-removed",
    ])
  })

  it("is empty both ways for no assignments, and history-only stays history", () => {
    expect(partitionAssignments([])).toEqual({ current: [], history: [] })
    const removedOnly = partitionAssignments([
      assignment({ id: "gone", status: "removed" }),
    ])
    expect(removedOnly.current).toEqual([])
    expect(removedOnly.history.map((a) => a.id)).toEqual(["gone"])
  })

  it("maps known status/source values to locale keys, unknown to null", () => {
    expect(assignmentStatusKey("active")).toBe(
      "organizations.appType.assignments.status.active"
    )
    expect(assignmentStatusKey("removed")).toBe(
      "organizations.appType.assignments.status.removed"
    )
    expect(assignmentStatusKey("paused")).toBeNull()
    expect(assignmentSourceKey("admin")).toBe(
      "organizations.appType.assignments.source.admin"
    )
    expect(assignmentSourceKey("backfill")).toBe(
      "organizations.appType.assignments.source.backfill"
    )
    expect(assignmentSourceKey("creation")).toBe(
      "organizations.appType.assignments.source.creation"
    )
    expect(assignmentSourceKey("import")).toBeNull()
  })
})

describe("assignmentActionState (#989 slice 2)", () => {
  const row = (
    applicationId: string,
    isPrimary: boolean,
    status = "active"
  ) => ({
    applicationId,
    status,
    isPrimary,
  })
  const primary = row("main", true)
  const secondary = row("extra", false)

  it("non-primary active row can be made primary and removed", () => {
    expect(
      assignmentActionState({
        assignment: secondary,
        assignments: [primary, secondary],
        canUpdate: true,
      })
    ).toEqual({
      canSetPrimary: true,
      canRemove: true,
      removeBlockedReasonKey: null,
    })
  })

  it("primary with other active assignments: remove explained before click, not offered", () => {
    expect(
      assignmentActionState({
        assignment: primary,
        assignments: [primary, secondary],
        canUpdate: true,
      })
    ).toEqual({
      canSetPrimary: false,
      canRemove: false,
      removeBlockedReasonKey:
        "organizations.appType.assignments.primaryRemoveBlocked",
    })
  })

  it("sole active primary can be removed (server leaves the org with none)", () => {
    expect(
      assignmentActionState({
        assignment: primary,
        assignments: [primary, row("gone", false, "removed")],
        canUpdate: true,
      }).canRemove
    ).toBe(true)
  })

  it("removed rows and callers without the permission get no actions", () => {
    expect(
      assignmentActionState({
        assignment: row("gone", false, "removed"),
        assignments: [primary],
        canUpdate: true,
      })
    ).toEqual({
      canSetPrimary: false,
      canRemove: false,
      removeBlockedReasonKey: null,
    })
    expect(
      assignmentActionState({
        assignment: secondary,
        assignments: [primary, secondary],
        canUpdate: false,
      })
    ).toEqual({
      canSetPrimary: false,
      canRemove: false,
      removeBlockedReasonKey: null,
    })
  })

  it("maps PRIMARY_REQUIRED / ORG_ASSIGNMENT_NOT_FOUND refusals to words", () => {
    expect(appTypeErrorKey("PRIMARY_REQUIRED")).toBe(
      "organizations.appType.assignments.primaryRequired"
    )
    expect(appTypeErrorKey("ORG_ASSIGNMENT_NOT_FOUND")).toBe(
      "organizations.appType.assignments.notFound"
    )
  })
})
