import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { eq } from "@avuny/db"
import {
  currencies,
  notificationLog,
  organizations,
  timezones,
} from "@avuny/db"
import { db } from "../../db.js"
import { renderText, unknownVariables } from "./platform-notification.render.js"
import type {
  NotificationSender,
  OutgoingMessage,
} from "./platform-notification.sender.js"
import {
  listNotificationLog,
  previewTemplate,
  sendTemplated,
} from "./platform-notification.service.js"

/** PAC10: a reminder goes out once per period, in the right locale, with checked variables. */
const tag = `n${Date.now()}`
let orgId = ""
const sent: OutgoingMessage[] = []
const okSender: NotificationSender = {
  send: async (m) => {
    sent.push(m)
  },
}
const badSender: NotificationSender = {
  send: async () => {
    throw new Error("boom")
  },
}

beforeAll(async () => {
  await db
    .insert(currencies)
    .values({ code: "EGP", name: "Egyptian pound" })
    .onConflictDoNothing()
  await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
  const [org] = await db
    .insert(organizations)
    .values({
      code: `ntf${tag}`,
      name: `Notify ${tag}`,
      defaultCurrency: "EGP",
      timezone: "UTC",
    })
    .returning()
  orgId = org!.id
})

afterAll(async () => {
  await db.delete(notificationLog).where(eq(notificationLog.orgId, orgId))
  await db.delete(organizations).where(eq(organizations.id, orgId))
})

describe("notification templates", () => {
  it("renders variables and finds the ones that are not allowed", () => {
    expect(renderText("Hi {{ orgName }}, {{missing}}!", { orgName: "A" })).toBe(
      "Hi A, !"
    )
    expect(unknownVariables(["{{orgName}} {{secret}}"], ["orgName"])).toEqual([
      "secret",
    ])
  })

  it("previews with sample values and rejects unknown variables", () => {
    const good = previewTemplate("trial.ending_reminder", {
      subject: "{{daysLeft}} days",
      body: "{{orgName}}",
    })
    expect(good).toMatchObject({
      success: true,
      data: { subject: "3 days", body: "Acme Trading" },
    })
    expect(
      previewTemplate("trial.ending_reminder", {
        subject: "x",
        body: "{{password}}",
      })
    ).toMatchObject({ success: false, error: "TEMPLATE_BAD_VARIABLE" })
    expect(previewTemplate("nope", { subject: "x", body: "y" })).toMatchObject({
      success: false,
      error: "TEMPLATE_NOT_FOUND",
    })
  })

  it("sends once per period, uses the locale, and logs failures", async () => {
    const input = {
      orgId,
      templateKey: "trial.ending_reminder",
      periodKey: "2026-12-01",
      to: "owner@example.com",
      locale: "ar" as const,
      vars: { orgName: "N", planName: "Pro", daysLeft: "3", link: "L" },
    }
    expect(await sendTemplated(db, okSender, input)).toEqual({ status: "sent" })
    expect(await sendTemplated(db, okSender, input)).toEqual({
      status: "skipped",
      reason: "already_sent",
    })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.subject).toContain("Pro")
    expect(sent[0]!.subject).toMatch(/[\u0600-\u06FF]/)

    const failed = await sendTemplated(db, badSender, {
      ...input,
      periodKey: "2026-12-02",
    })
    expect(failed).toEqual({ status: "failed" })
    expect(
      await sendTemplated(db, okSender, { ...input, templateKey: "nope" })
    ).toEqual({ status: "skipped", reason: "unknown_template" })

    const log = await listNotificationLog(db, { limit: 100 })
    const mine = log.success
      ? log.data.items.filter((i) => i.orgId === orgId)
      : []
    expect(mine.map((m) => `${m.periodKey}:${m.status}`).sort()).toEqual([
      "2026-12-01:sent",
      "2026-12-02:failed",
    ])
    expect(mine.find((m) => m.status === "failed")!.error).toBe("boom")
  })
})
