import { and, desc, eq } from "@avuny/db"
import {
  notificationLog,
  notificationTemplates,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  NOTIFICATION_LOCALES,
  PLATFORM_AUDIT_ACTIONS,
  PlatformTemplateErrorCode as Code,
  type NotificationLogList,
  type NotificationLogQuery,
  type NotificationPreview,
  type NotificationTemplate,
  type NotificationTemplateList,
  type SaveNotificationTemplate,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"
import {
  renderText,
  unbalancedConditionals,
  unknownVariables,
} from "./platform-notification.render.js"
import type { NotificationSender } from "./platform-notification.sender.js"
import {
  TEMPLATE_DEFINITIONS,
  findDefinition,
  type Locale,
} from "./platform-notification.templates.js"

type R<T> = Result<T>
const failCode = (code: string) => fail({ error: code, msg: code })

/** The text in effect: the admin's saved row, else the starter default. */
async function effective(db: DB, key: string, locale: Locale) {
  const def = findDefinition(key)
  if (!def) return null
  const [row] = await db
    .select()
    .from(notificationTemplates)
    .where(
      and(
        eq(notificationTemplates.key, key),
        eq(notificationTemplates.locale, locale)
      )
    )
  return {
    def,
    subject: row?.subject ?? def.defaults[locale].subject,
    body: row?.body ?? def.defaults[locale].body,
    customized: !!row,
    updatedAt: row?.updatedAt ?? null,
  }
}

export async function listTemplates(
  db: DB
): Promise<R<NotificationTemplateList>> {
  const rows = await db.select().from(notificationTemplates)
  const items: NotificationTemplate[] = []
  for (const def of TEMPLATE_DEFINITIONS) {
    for (const locale of NOTIFICATION_LOCALES) {
      const row = rows.find((r) => r.key === def.key && r.locale === locale)
      items.push({
        key: def.key,
        locale,
        description: def.description,
        variables: [...def.variables],
        subject: row?.subject ?? def.defaults[locale].subject,
        body: row?.body ?? def.defaults[locale].body,
        customized: !!row,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      })
    }
  }
  return ok({ data: { items } })
}

export async function saveTemplate(
  db: DB,
  admin: PlatformAdmin,
  key: string,
  locale: Locale,
  input: SaveNotificationTemplate,
  ctx: RequestContext
): Promise<R<NotificationTemplate>> {
  const def = findDefinition(key)
  if (!def) return failCode(Code.TEMPLATE_NOT_FOUND)
  if (unknownVariables([input.subject, input.body], def.variables).length > 0)
    return failCode(Code.TEMPLATE_BAD_VARIABLE)
  if (unbalancedConditionals([input.subject, input.body]))
    return failCode(Code.TEMPLATE_BAD_VARIABLE)
  await db.transaction(async (tx) => {
    await tx
      .insert(notificationTemplates)
      .values({ key, locale, ...input, updatedBy: admin.id })
      .onConflictDoUpdate({
        target: [notificationTemplates.key, notificationTemplates.locale],
        set: { ...input, updatedBy: admin.id, updatedAt: new Date() },
      })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.TEMPLATE_SAVED,
      resource: "platform-template",
      resourceId: `${key}:${locale}`,
      ipAddress: ctx.ipAddress,
    })
  })
  const list = await listTemplates(db)
  const item = list.success
    ? list.data.items.find((i) => i.key === key && i.locale === locale)
    : undefined
  return item ? ok({ data: item }) : failCode(Code.TEMPLATE_NOT_FOUND)
}

/** Live preview with sample values. Rejects variables outside the allowed list like save does. */
export function previewTemplate(
  key: string,
  input: SaveNotificationTemplate
): R<NotificationPreview> {
  const def = findDefinition(key)
  if (!def) return failCode(Code.TEMPLATE_NOT_FOUND)
  if (unknownVariables([input.subject, input.body], def.variables).length > 0)
    return failCode(Code.TEMPLATE_BAD_VARIABLE)
  if (unbalancedConditionals([input.subject, input.body]))
    return failCode(Code.TEMPLATE_BAD_VARIABLE)
  return ok({
    data: {
      subject: renderText(input.subject, def.sample),
      body: renderText(input.body, def.sample),
    },
  })
}

/** "Send test to me": the text in effect, sample values, to the signed-in admin only. Not logged per org. */
export async function sendTestToAdmin(
  db: DB,
  sender: NotificationSender,
  admin: PlatformAdmin,
  key: string,
  locale: Locale,
  ctx: RequestContext
): Promise<R<{ sentTo: string }>> {
  const eff = await effective(db, key, locale)
  if (!eff) return failCode(Code.TEMPLATE_NOT_FOUND)
  try {
    await sender.send({
      to: admin.email,
      subject: renderText(eff.subject, eff.def.sample),
      body: renderText(eff.body, eff.def.sample),
    })
  } catch {
    return failCode(Code.TEMPLATE_SEND_FAILED)
  }
  await writePlatformAudit(db, {
    adminId: admin.id,
    action: PLATFORM_AUDIT_ACTIONS.TEMPLATE_TEST_SENT,
    resource: "platform-template",
    resourceId: `${key}:${locale}`,
    ipAddress: ctx.ipAddress,
  })
  return ok({ data: { sentTo: admin.email } })
}

export interface SendTemplatedInput {
  orgId: string
  templateKey: string
  /** Makes the send once-only, for example "2026-12" or the trial end date. */
  periodKey: string
  to: string
  locale?: Locale
  vars: Record<string, string>
}

export type SendTemplatedResult =
  | { status: "sent" | "failed" }
  | { status: "skipped"; reason: "already_sent" | "unknown_template" }

/**
 * Send a template to an organization once per period (PAC10). The log row is claimed first with
 * ON CONFLICT DO NOTHING, so a second run (or a parallel one) skips. A failed send keeps its row
 * with the error; it is not retried automatically within the same period.
 */
export async function sendTemplated(
  db: DB,
  sender: NotificationSender,
  input: SendTemplatedInput
): Promise<SendTemplatedResult> {
  const locale: Locale = input.locale ?? "en"
  const eff = await effective(db, input.templateKey, locale)
  if (!eff) return { status: "skipped", reason: "unknown_template" }
  const [claim] = await db
    .insert(notificationLog)
    .values({
      orgId: input.orgId,
      templateKey: input.templateKey,
      periodKey: input.periodKey,
      locale,
      recipient: input.to,
    })
    .onConflictDoNothing()
    .returning({ id: notificationLog.id })
  if (!claim) return { status: "skipped", reason: "already_sent" }
  try {
    await sender.send({
      to: input.to,
      subject: renderText(eff.subject, input.vars),
      body: renderText(eff.body, input.vars),
    })
    await db
      .update(notificationLog)
      .set({ status: "sent", sentAt: new Date() })
      .where(eq(notificationLog.id, claim.id))
    return { status: "sent" }
  } catch (e) {
    await db
      .update(notificationLog)
      .set({
        status: "failed",
        error: (e instanceof Error ? e.message : String(e)).slice(0, 500),
      })
      .where(eq(notificationLog.id, claim.id))
    return { status: "failed" }
  }
}

export async function listNotificationLog(
  db: DB,
  query: NotificationLogQuery
): Promise<R<NotificationLogList>> {
  const rows = await db
    .select()
    .from(notificationLog)
    .where(
      and(
        query.templateKey
          ? eq(notificationLog.templateKey, query.templateKey)
          : undefined,
        query.status ? eq(notificationLog.status, query.status) : undefined
      )
    )
    .orderBy(desc(notificationLog.createdAt))
    .limit(query.limit)
  return ok({
    data: {
      items: rows.map((r) => ({
        id: r.id,
        orgId: r.orgId,
        templateKey: r.templateKey,
        periodKey: r.periodKey,
        locale: r.locale,
        recipient: r.recipient,
        status: r.status,
        error: r.error,
        sentAt: r.sentAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    },
  })
}
