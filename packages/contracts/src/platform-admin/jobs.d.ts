import { z } from "@avuny/zod";
/** Scheduled jobs screen (A6-04, PLATFORM-ADMIN-SPEC 7). Handlers are code; admins edit data only. */
export declare const PlatformJobErrorCode: {
    readonly JOB_NOT_FOUND: "JOB_NOT_FOUND";
    readonly JOB_BAD_SCHEDULE: "JOB_BAD_SCHEDULE";
    readonly JOB_BAD_PARAMS: "JOB_BAD_PARAMS";
};
export type PlatformJobErrorCode = (typeof PlatformJobErrorCode)[keyof typeof PlatformJobErrorCode];
export declare const PlatformJobSchema: z.ZodObject<{
    key: z.ZodString;
    description: z.ZodString;
    enabled: z.ZodBoolean;
    schedule: z.ZodString;
    defaultSchedule: z.ZodString;
    params: z.ZodRecord<z.ZodString, z.ZodUnknown>;
    lastRunAt: z.ZodNullable<z.ZodString>;
    nextRunAt: z.ZodNullable<z.ZodString>;
    lastStatus: z.ZodNullable<z.ZodEnum<{
        succeeded: "succeeded";
        running: "running";
        failed: "failed";
    }>>;
}, z.core.$strip>;
export type PlatformJob = z.infer<typeof PlatformJobSchema>;
export declare const PlatformJobListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        description: z.ZodString;
        enabled: z.ZodBoolean;
        schedule: z.ZodString;
        defaultSchedule: z.ZodString;
        params: z.ZodRecord<z.ZodString, z.ZodUnknown>;
        lastRunAt: z.ZodNullable<z.ZodString>;
        nextRunAt: z.ZodNullable<z.ZodString>;
        lastStatus: z.ZodNullable<z.ZodEnum<{
            succeeded: "succeeded";
            running: "running";
            failed: "failed";
        }>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformJobList = z.infer<typeof PlatformJobListSchema>;
export declare const PlatformJobParamsSchema: z.ZodObject<{
    jobKey: z.ZodString;
}, z.core.$strip>;
export declare const UpdatePlatformJobSchema: z.ZodObject<{
    enabled: z.ZodOptional<z.ZodBoolean>;
    schedule: z.ZodOptional<z.ZodString>;
    params: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
}, z.core.$strip>;
export type UpdatePlatformJob = z.infer<typeof UpdatePlatformJobSchema>;
export declare const PlatformJobRunSchema: z.ZodObject<{
    id: z.ZodString;
    jobKey: z.ZodString;
    startedAt: z.ZodString;
    finishedAt: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        succeeded: "succeeded";
        running: "running";
        failed: "failed";
    }>;
    processedCount: z.ZodNumber;
    error: z.ZodNullable<z.ZodString>;
    triggeredBy: z.ZodEnum<{
        admin: "admin";
        cron: "cron";
    }>;
}, z.core.$strip>;
export type PlatformJobRun = z.infer<typeof PlatformJobRunSchema>;
export declare const PlatformJobRunListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        jobKey: z.ZodString;
        startedAt: z.ZodString;
        finishedAt: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            succeeded: "succeeded";
            running: "running";
            failed: "failed";
        }>;
        processedCount: z.ZodNumber;
        error: z.ZodNullable<z.ZodString>;
        triggeredBy: z.ZodEnum<{
            admin: "admin";
            cron: "cron";
        }>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformJobRunList = z.infer<typeof PlatformJobRunListSchema>;
//# sourceMappingURL=jobs.d.ts.map