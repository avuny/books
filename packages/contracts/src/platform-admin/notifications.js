import { z } from "@avuny/zod";
/** Notification templates and log (A6-03, PLATFORM-ADMIN-SPEC 7.3). */
export const PlatformTemplateErrorCode = {
    TEMPLATE_NOT_FOUND: "TEMPLATE_NOT_FOUND",
    TEMPLATE_BAD_VARIABLE: "TEMPLATE_BAD_VARIABLE",
    TEMPLATE_SEND_FAILED: "TEMPLATE_SEND_FAILED",
};
export const NOTIFICATION_LOCALES = ["en", "ar"];
export const NotificationLocaleSchema = z.enum(NOTIFICATION_LOCALES);
export const NotificationTemplateSchema = z.object({
    key: z.string(),
    locale: NotificationLocaleSchema,
    description: z.string(),
    /** Variables this template may use, written {{name}}. */
    variables: z.array(z.string()),
    subject: z.string(),
    body: z.string(),
    /** True when an admin has saved text; false when the starter default is in effect. */
    customized: z.boolean(),
    updatedAt: z.string().nullable(),
});
export const NotificationTemplateListSchema = z.object({
    items: z.array(NotificationTemplateSchema),
});
export const NotificationTemplateParamsSchema = z.object({
    templateKey: z.string().min(1).max(80),
    locale: NotificationLocaleSchema,
});
export const SaveNotificationTemplateSchema = z.object({
    subject: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(5000),
});
export const NotificationPreviewSchema = z.object({
    subject: z.string(),
    body: z.string(),
});
export const NotificationTestSendResultSchema = z.object({
    sentTo: z.string(),
});
export const NotificationLogEntrySchema = z.object({
    id: z.string().uuid(),
    orgId: z.string().uuid(),
    templateKey: z.string(),
    periodKey: z.string(),
    locale: z.string(),
    recipient: z.string(),
    status: z.enum(["pending", "sent", "failed"]),
    error: z.string().nullable(),
    sentAt: z.string().nullable(),
    createdAt: z.string(),
});
export const NotificationLogQuerySchema = z.object({
    templateKey: z.string().max(80).optional(),
    status: z.enum(["pending", "sent", "failed"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const NotificationLogListSchema = z.object({
    items: z.array(NotificationLogEntrySchema),
});
