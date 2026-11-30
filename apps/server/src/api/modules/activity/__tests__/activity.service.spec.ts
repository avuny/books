import { describe, expect, it } from "vitest"
import { RoleErrorCode } from "@avuny/contracts"
import { ActivityErrorCode } from "@avuny/contracts/activity"
import type { CrmActivity } from "@avuny/db"
import { createActivityService } from "../activity.service.js"
import {
  ACTIVITY_TEST_NOW,
  FakeActivityLog,
  FakeModuleGate,
  FakeParentPort,
  FakePermissionChecker,
  createFakeActivityRepository,
  makeActivityRow,
} from "../testing.js"

const ACTOR = "actor-1"
const ORG = "org-1"
const LEAD_ID = "lead-1"
const OPP_ID = "opp-1"

function setup(initial: CrmActivity[] = [makeActivityRow()]) {
  const repository = createFakeActivityRepository(initial)
  const permissions = new FakePermissionChecker(true)
  const activityLog = new FakeActivityLog()
  const modules = new FakeModuleGate({ crm: "enabled" })
  const leads = new FakeParentPort([{ id: LEAD_ID, ownerId: "owner-1" }])
  const opportunities = new FakeParentPort([
    { id: OPP_ID, ownerId: "owner-2" },
  ])
  const service = createActivityService({
    repository,
    permissions,
    activityLog,
    modules,
    leads,
    opportunities,
  })
  return {
    service,
    repository,
    permissions,
    activityLog,
    modules,
    leads,
    opportunities,
  }
}

const taskInput = {
  leadId: LEAD_ID,
  type: "TASK" as const,
  title: "Call Sara",
  dueAt: "2026-12-01T09:00:00.000Z",
}

describe("activity service", () => {
  /* ---------------------------------------------------------- authorization */

  const requiredCalls = [
    [
      "create",
      (t: ReturnType<typeof setup>) => t.service.create(ACTOR, ORG, taskInput),
    ],
    [
      "get",
      (t: ReturnType<typeof setup>) =>
        t.service.get(ACTOR, ORG, "activity-1"),
    ],
    [
      "list",
      (t: ReturnType<typeof setup>) =>
        t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined }),
    ],
    [
      "listOptions",
      (t: ReturnType<typeof setup>) =>
        t.service.listOptions(ACTOR, ORG, { limit: 20, search: undefined }),
    ],
    [
      "update",
      (t: ReturnType<typeof setup>) =>
        t.service.update(ACTOR, ORG, "activity-1", { title: "New" }, { title: "New" }),
    ],
    [
      "delete",
      (t: ReturnType<typeof setup>) =>
        t.service.delete(ACTOR, ORG, "activity-1"),
    ],
    [
      "completeTask",
      (t: ReturnType<typeof setup>) =>
        t.service.completeTask(ACTOR, ORG, "activity-1", {}),
    ],
    [
      "cancelActivity",
      (t: ReturnType<typeof setup>) =>
        t.service.cancelActivity(ACTOR, ORG, "activity-1", {}),
    ],
  ] as const

  it.each(requiredCalls)("denies %s without permission", async (_name, run) => {
    const t = setup()
    t.permissions.setAllow(false)

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("checks the permission before the module gate", async () => {
    const t = setup()
    t.permissions.setAllow(false)
    t.modules.setState("crm", "disabled")

    const result = await t.service.create(ACTOR, ORG, taskInput)

    expect(result).toMatchObject({
      success: false,
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
    })
  })

  /* ---------------------------------------------------------- module gate */

  it.each([
    ["create", (t: ReturnType<typeof setup>) => t.service.create(ACTOR, ORG, taskInput)],
    ["update", (t: ReturnType<typeof setup>) => t.service.update(ACTOR, ORG, "activity-1", { title: "New" }, { title: "New" })],
    ["delete", (t: ReturnType<typeof setup>) => t.service.delete(ACTOR, ORG, "activity-1")],
    ["completeTask", (t: ReturnType<typeof setup>) => t.service.completeTask(ACTOR, ORG, "activity-1", {})],
    ["cancelActivity", (t: ReturnType<typeof setup>) => t.service.cancelActivity(ACTOR, ORG, "activity-1", {})],
  ] as const)("rejects %s while CRM is disabled (ACT-R5)", async (_name, run) => {
    const t = setup()
    t.modules.setState("crm", "disabled")

    const result = await run(t)

    expect(result).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_MODULE_DISABLED,
    })
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("does not gate reads while CRM is disabled", async () => {
    const t = setup()
    t.modules.setState("crm", "disabled")

    expect((await t.service.get(ACTOR, ORG, "activity-1")).success).toBe(true)
    expect((await t.service.list(ACTOR, ORG, { page: 1, pageSize: 20, search: undefined })).success).toBe(true)
  })

  /* ---------------------------------------------------------- create */

  it("rejects zero parents and two parents (ACT-R2, ACT-AC1)", async () => {
    const t = setup([])
    const noParent = await t.service.create(ACTOR, ORG, {
      type: "NOTE",
      title: "Orphan",
    })
    expect(noParent).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED,
    })
    const twoParents = await t.service.create(ACTOR, ORG, {
      leadId: LEAD_ID,
      opportunityId: OPP_ID,
      type: "NOTE",
      title: "Two parents",
    })
    expect(twoParents).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED,
    })
  })

  it("rejects a missing lead parent and a missing opportunity parent (ACT-R2)", async () => {
    const t = setup([])
    const missingLead = await t.service.create(ACTOR, ORG, {
      leadId: "missing-lead",
      type: "NOTE",
      title: "x",
    })
    expect(missingLead).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_LEAD_NOT_FOUND,
    })
    const missingOpp = await t.service.create(ACTOR, ORG, {
      opportunityId: "missing-opp",
      type: "NOTE",
      title: "x",
    })
    expect(missingOpp).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_OPPORTUNITY_NOT_FOUND,
    })
  })

  it("rejects a TASK without due_at and accepts one with a past due_at (ACT-R7, ACT-AC1)", async () => {
    const t = setup([])
    const noDue = await t.service.create(ACTOR, ORG, {
      leadId: LEAD_ID,
      type: "TASK",
      title: "No due date",
    })
    expect(noDue).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED,
    })
    const pastDue = await t.service.create(ACTOR, ORG, {
      leadId: LEAD_ID,
      type: "TASK",
      title: "Already overdue",
      dueAt: "2020-06-01T09:00:00.000Z",
    })
    expect(pastDue.success).toBe(true)
  })

  it("creates a non-TASK activity COMPLETED without a client completed_at (ACT-AC1)", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, {
      leadId: LEAD_ID,
      type: "CALL",
      title: "Called Sara",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.status).toBe("COMPLETED")
      // completedAt/dueAt are the service's now (real time), not the
      // fake's fixed createdAt — they must agree with each other.
      expect(result.data.completedAt).not.toBeNull()
      expect(result.data.completedAt).toBe(result.data.dueAt)
    }
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("crm_activity.created")
  })

  it("defaults the assignee to the parent owner (ACT-R8)", async () => {
    const t = setup([])
    const onLead = await t.service.create(ACTOR, ORG, taskInput)
    expect(onLead.success).toBe(true)
    if (onLead.success) expect(onLead.data.assigneeId).toBe("owner-1")
    const onOpp = await t.service.create(ACTOR, ORG, {
      opportunityId: OPP_ID,
      type: "TASK",
      title: "Follow up deal",
      dueAt: "2026-12-01T09:00:00.000Z",
    })
    expect(onOpp.success).toBe(true)
    if (onOpp.success) expect(onOpp.data.assigneeId).toBe("owner-2")
  })

  it("keeps an explicit assignee", async () => {
    const t = setup([])
    const result = await t.service.create(ACTOR, ORG, {
      ...taskInput,
      assigneeId: "someone-else",
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.assigneeId).toBe("someone-else")
  })

  /* ---------------------------------------------------------- get / list */

  it("returns 404 for another organization's activity and for soft-deleted rows (ACT-R1, ACT-R10)", async () => {
    const t = setup([
      makeActivityRow({ id: "gone", deletedAt: ACTIVITY_TEST_NOW }),
    ])
    expect(
      await t.service.get(ACTOR, "org-2", "activity-1")
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND,
    })
    expect(await t.service.get(ACTOR, ORG, "gone")).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND,
    })
  })

  it("lists with filters and rejects two parent filters (ACT-AC1)", async () => {
    const t = setup([
      makeActivityRow({
        id: "a-1",
        type: "TASK",
        assigneeId: "owner-1",
        // Not overdue: due in the far future (real now is 2026-11-30).
        dueAt: new Date("2999-01-01T00:00:00Z"),
      }),
      makeActivityRow({
        id: "a-2",
        type: "NOTE",
        leadId: null,
        opportunityId: OPP_ID,
        completedAt: ACTIVITY_TEST_NOW,
      }),
      makeActivityRow({
        id: "a-3",
        type: "TASK",
        dueAt: new Date("2020-01-01T00:00:00Z"),
      }),
    ])
    const byLead = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      leadId: LEAD_ID,
      search: undefined,
    })
    expect(byLead.success).toBe(true)
    if (byLead.success) expect(byLead.data.total).toBe(2)

    const overdue = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      overdue: true,
      search: undefined,
    })
    expect(overdue.success).toBe(true)
    if (overdue.success) {
      expect(overdue.data.items.map((i) => i.id)).toEqual(["a-3"])
    }

    const completed = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      completed: true,
      search: undefined,
    })
    expect(completed.success).toBe(true)
    if (completed.success) {
      expect(completed.data.items.map((i) => i.id)).toEqual(["a-2"])
    }

    const both = await t.service.list(ACTOR, ORG, {
      page: 1,
      pageSize: 20,
      leadId: LEAD_ID,
      opportunityId: OPP_ID,
      search: undefined,
    })
    expect(both).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_PARENT_REQUIRED,
    })
  })

  it("lists options with cursor pagination", async () => {
    // Cursor ids must be UUIDs: decodeCursor validates them against
    // ActivityOptionCursorSchema and a non-UUID restarts at page one.
    const id1 = "11111111-1111-4111-8111-111111111111"
    const id2 = "22222222-2222-4222-8222-222222222222"
    const t = setup([
      makeActivityRow({ id: id1, title: "Alpha" }),
      makeActivityRow({ id: id2, title: "Beta" }),
    ])
    const page1 = await t.service.listOptions(ACTOR, ORG, { limit: 1, search: undefined })
    expect(page1.success).toBe(true)
    if (page1.success) {
      expect(page1.data.items).toHaveLength(1)
      expect(page1.data.nextCursor).toBeDefined()
      const page2 = await t.service.listOptions(ACTOR, ORG, {
        limit: 1,
        cursor: page1.data.nextCursor ?? undefined,
        search: undefined,
      })
      expect(page2.success).toBe(true)
      if (page2.success) {
        expect(page2.data.items).toHaveLength(1)
        expect(page2.data.items[0]?.id).not.toBe(page1.data.items[0]?.id)
      }
    }
  })

  /* ---------------------------------------------------------- update */

  it("updates an OPEN activity and audits the changed fields", async () => {
    const t = setup()
    const result = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "Renamed", dueAt: "2026-12-02T09:00:00.000Z" },
      { title: "Renamed", dueAt: "2026-12-02T09:00:00.000Z" }
    )
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.title).toBe("Renamed")
      expect(result.data.status).toBe("OPEN")
    }
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("crm_activity.updated")
    expect(t.activityLog.entries[0]?.metadata).toMatchObject({
      changedFields: ["title", "dueAt"],
    })
  })

  it("rejects status fields with 409 and parent/type fields with 422 (ACT-R4, ACT-AC2)", async () => {
    const t = setup()
    const withStatus = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "x" },
      { title: "x", status: "COMPLETED" }
    )
    expect(withStatus).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
    const withCompletedAt = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "x" },
      { title: "x", completedAt: "2026-01-02T00:00:00.000Z" }
    )
    expect(withCompletedAt).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
    const withParent = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "x" },
      { title: "x", leadId: "other-lead" }
    )
    expect(withParent).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_IMMUTABLE_FIELD,
    })
    const withType = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "x" },
      { title: "x", type: "NOTE" }
    )
    expect(withType).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_IMMUTABLE_FIELD,
    })
    expect(t.activityLog.entries).toHaveLength(0)
  })

  it("rejects updating a COMPLETED activity and clearing a TASK due date (ACT-R4, ACT-R7)", async () => {
    const closed = setup([
      makeActivityRow({ completedAt: ACTIVITY_TEST_NOW }),
    ])
    const result = await closed.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { title: "Too late" },
      { title: "Too late" }
    )
    expect(result).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })

    const t = setup()
    const cleared = await t.service.update(
      ACTOR,
      ORG,
      "activity-1",
      { dueAt: null },
      { dueAt: null }
    )
    expect(cleared).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_DUE_REQUIRED,
    })
  })

  /* ---------------------------------------------------------- delete */

  it("soft-deletes any activity and hides it afterwards (ACT-R10)", async () => {
    const t = setup()
    const result = await t.service.delete(ACTOR, ORG, "activity-1")
    expect(result).toMatchObject({ success: true, data: { id: "activity-1" } })
    expect(await t.service.get(ACTOR, ORG, "activity-1")).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_ACTIVITY_NOT_FOUND,
    })
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("crm_activity.deleted")
    expect(t.activityLog.entries[0]?.metadata).toMatchObject({ from: "OPEN" })
  })

  /* ---------------------------------------------------------- complete */

  it("completes a TASK with outcome and audits it, without touching the parent (ACT-R3, ACT-AC2)", async () => {
    const t = setup()
    const leadBefore = await t.leads.findById(ORG, LEAD_ID)
    const result = await t.service.completeTask(ACTOR, ORG, "activity-1", {
      outcome: "Agreed to meet Tuesday",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.status).toBe("COMPLETED")
      expect(result.data.completedAt).not.toBeNull()
      expect(result.data.outcome).toBe("Agreed to meet Tuesday")
    }
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("crm_activity.completed")
    expect(t.activityLog.entries[0]?.metadata).toMatchObject({
      from: "OPEN",
      to: "COMPLETED",
    })
    // The parent port is read-only: completing never writes the parent.
    expect(await t.leads.findById(ORG, LEAD_ID)).toEqual(leadBefore)
  })

  it("rejects completing a non-TASK, completing twice, and cancelling a non-OPEN activity (ACT-AC2)", async () => {
    const note = setup([
      makeActivityRow({ type: "NOTE", completedAt: ACTIVITY_TEST_NOW }),
    ])
    expect(
      await note.service.completeTask(ACTOR, ORG, "activity-1", {})
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })

    const t = setup()
    expect(
      (await t.service.completeTask(ACTOR, ORG, "activity-1", {})).success
    ).toBe(true)
    expect(
      await t.service.completeTask(ACTOR, ORG, "activity-1", {})
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
    expect(
      await t.service.cancelActivity(ACTOR, ORG, "activity-1", {})
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
  })

  it("completing with follow_up creates exactly one TASK and links it (ACT-R9, ACT-D4)", async () => {
    const t = setup()
    const result = await t.service.completeTask(ACTOR, ORG, "activity-1", {
      outcome: "Send the proposal",
      followUp: {
        title: "Send proposal",
        dueAt: "2026-12-03T09:00:00.000Z",
      },
    })
    expect(result.success).toBe(true)
    let followUpId: string | undefined
    if (result.success) {
      followUpId = result.data.followUpActivityId ?? undefined
      expect(followUpId).toBeDefined()
    }
    expect(followUpId).toBeDefined()
    const followUp = await t.repository.findById(ORG, followUpId as string)
    expect(followUp).not.toBeNull()
    expect(followUp?.type).toBe("TASK")
    expect(followUp?.leadId).toBe(LEAD_ID)
    expect(followUp?.opportunityId).toBeNull()
    expect(followUp?.orgId).toBe(ORG)
    expect(followUp?.assigneeId).toBe(ACTOR)
    expect(followUp?.dueAt?.toISOString()).toBe("2026-12-03T09:00:00.000Z")
    // Exactly one follow-up exists for the source activity.
    const all = await t.repository.list(ORG, { page: 1, pageSize: 20 })
    expect(all.total).toBe(2)
    expect(
      t.activityLog.entries[0]?.metadata
    ).toMatchObject({ followUpActivityId: followUpId })

    // A retried complete is rejected and creates no second follow-up.
    expect(
      await t.service.completeTask(ACTOR, ORG, "activity-1", {
        followUp: { title: "Again", dueAt: "2026-12-04T09:00:00.000Z" },
      })
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
    const after = await t.repository.list(ORG, { page: 1, pageSize: 20 })
    expect(after.total).toBe(2)
  })

  /* ---------------------------------------------------------- cancel */

  it("cancels an OPEN TASK with the reason in outcome and audits it", async () => {
    const t = setup()
    const result = await t.service.cancelActivity(ACTOR, ORG, "activity-1", {
      reason: "Client asked to stop",
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.status).toBe("CANCELLED")
      expect(result.data.cancelledAt).not.toBeNull()
      expect(result.data.outcome).toBe("Client asked to stop")
    }
    expect(t.activityLog.entries).toHaveLength(1)
    expect(t.activityLog.entries[0]?.action).toBe("crm_activity.cancelled")
    expect(t.activityLog.entries[0]?.metadata).toMatchObject({
      from: "OPEN",
      to: "CANCELLED",
    })
  })

  it("rejects cancelling a non-TASK and cancelling twice", async () => {
    const note = setup([
      makeActivityRow({ type: "NOTE", completedAt: ACTIVITY_TEST_NOW }),
    ])
    expect(
      await note.service.cancelActivity(ACTOR, ORG, "activity-1", {})
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })

    const t = setup()
    expect(
      (await t.service.cancelActivity(ACTOR, ORG, "activity-1", {})).success
    ).toBe(true)
    expect(
      await t.service.cancelActivity(ACTOR, ORG, "activity-1", {})
    ).toMatchObject({
      success: false,
      error: ActivityErrorCode.CRM_INVALID_TRANSITION,
    })
  })
})
