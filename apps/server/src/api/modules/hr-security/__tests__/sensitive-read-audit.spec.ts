import { describe, expect, it } from "vitest"
import { InMemoryActivityLog } from "../../activity-log/testing.js"
import { auditSensitiveRead } from "../sensitive-read-audit.js"

const input = {
  orgId: "org-1",
  actorId: "actor-1",
  action: "employee.sensitive_read",
  resourceId: "employee-1",
  grant: "read_sensitive:employee",
  surface: "detail",
} as const

describe("auditSensitiveRead (D-SEC-2/3/4, #464)", () => {
  it("writes one required entry and allows disclosure on success", async () => {
    const activityLog = new InMemoryActivityLog()

    const audited = await auditSensitiveRead(activityLog, input)

    expect(audited).toBe(true)
    expect(activityLog.entries).toEqual([
      {
        orgId: "org-1",
        actorId: "actor-1",
        action: "employee.sensitive_read",
        resourceId: "employee-1",
        metadata: { grant: "read_sensitive:employee", surface: "detail" },
      },
    ])
    expect(activityLog.calls).toEqual([
      expect.objectContaining({ opts: { required: true } }),
    ])
  })

  it("returns false when the required write fails, so the caller masks", async () => {
    const activityLog = new InMemoryActivityLog()
    activityLog.failNext = true

    const audited = await auditSensitiveRead(activityLog, input)

    expect(audited).toBe(false)
    expect(activityLog.entries).toHaveLength(0)
  })

  it("keeps metadata to exactly the grant/surface allowlist", async () => {
    const activityLog = new InMemoryActivityLog()

    await auditSensitiveRead(activityLog, {
      ...input,
      action: "hr_grade.sensitive_read",
      resourceId: "grade-1",
      grant: "read_sensitive:hr-grade",
      surface: "update",
    })

    const metadata = activityLog.entries[0]?.metadata ?? {}
    expect(Object.keys(metadata).sort()).toEqual(["grant", "surface"])
    expect(metadata).toEqual({
      grant: "read_sensitive:hr-grade",
      surface: "update",
    })
  })
})
