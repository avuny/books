import { z } from "@avuny/zod";
/** Notification templates and log (A6-03, PLATFORM-ADMIN-SPEC 7.3). */
export declare const PlatformTemplateErrorCode: {
    readonly TEMPLATE_NOT_FOUND: "TEMPLATE_NOT_FOUND";
    readonly TEMPLATE_BAD_VARIABLE: "TEMPLATE_BAD_VARIABLE";
    readonly TEMPLATE_SEND_FAILED: "TEMPLATE_SEND_FAILED";
};
export type PlatformTemplateErrorCode = (typeof PlatformTemplateErrorCode)[keyof typeof PlatformTemplateErrorCode];
export declare const NOTIFICATION_LOCALES: readonly ["en", "ar"];
export declare const NotificationLocaleSchema: z.ZodEnum<{
    en: "en";
    ar: "ar";
}>;
export declare const NotificationTemplateSchema: z.ZodObject<{
    key: z.ZodString;
    locale: z.ZodEnum<{
        en: "en";
        ar: "ar";
    }>;
    description: z.ZodString;
    variables: z.ZodArray<z.ZodString>;
    subject: z.ZodString;
    body: z.ZodString;
    customized: z.ZodBoolean;
    updatedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type NotificationTemplate = z.infer<typeof NotificationTemplateSchema>;
export declare const NotificationTemplateListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        locale: z.ZodEnum<{
            en: "en";
            ar: "ar";
        }>;
        description: z.ZodString;
        variables: z.ZodArray<z.ZodString>;
        subject: z.ZodString;
        body: z.ZodString;
        customized: z.ZodBoolean;
        updatedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type NotificationTemplateList = z.infer<typeof NotificationTemplateListSchema>;
export declare const NotificationTemplateParamsSchema: z.ZodObject<{
    templateKey: z.ZodString;
    locale: z.ZodEnum<{
        en: "en";
        ar: "ar";
    }>;
}, z.core.$strip>;
export declare const SaveNotificationTemplateSchema: z.ZodObject<{
    subject: z.ZodString;
    body: z.ZodString;
}, z.core.$strip>;
export type SaveNotificationTemplate = z.infer<typeof SaveNotificationTemplateSchema>;
export declare const NotificationPreviewSchema: z.ZodObject<{
    subject: z.ZodString;
    body: z.ZodString;
}, z.core.$strip>;
export type NotificationPreview = z.infer<typeof NotificationPreviewSchema>;
export declare const NotificationTestSendResultSchema: z.ZodObject<{
    sentTo: z.ZodString;
}, z.core.$strip>;
export declare const NotificationLogEntrySchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    templateKey: z.ZodString;
    periodKey: z.ZodString;
    locale: z.ZodString;
    recipient: z.ZodString;
    status: z.ZodEnum<{
        pending: "pending";
        failed: "failed";
        sent: "sent";
    }>;
    error: z.ZodNullable<z.ZodString>;
    sentAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type NotificationLogEntry = z.infer<typeof NotificationLogEntrySchema>;
export declare const NotificationLogQuerySchema: z.ZodObject<{
    templateKey: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        pending: "pending";
        failed: "failed";
        sent: "sent";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type NotificationLogQuery = z.infer<typeof NotificationLogQuerySchema>;
export declare const NotificationLogListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        templateKey: z.ZodString;
        periodKey: z.ZodString;
        locale: z.ZodString;
        recipient: z.ZodString;
        status: z.ZodEnum<{
            pending: "pending";
            failed: "failed";
            sent: "sent";
        }>;
        error: z.ZodNullable<z.ZodString>;
        sentAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type NotificationLogList = z.infer<typeof NotificationLogListSchema>;
//# sourceMappingURL=notifications.d.ts.map