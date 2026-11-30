import { z } from "@avuny/zod";
export declare const OrganizationStatusSchema: z.ZodEnum<{
    closed: "closed";
    active: "active";
    suspended: "suspended";
}>;
export type OrganizationStatus = z.infer<typeof OrganizationStatusSchema>;
export declare const OrganizationMemberTypeSchema: z.ZodEnum<{
    owner: "owner";
    managed: "managed";
    portal: "portal";
}>;
export type OrganizationMemberType = z.infer<typeof OrganizationMemberTypeSchema>;
export declare const OrganizationActionSchema: z.ZodEnum<{
    "read:organization": "read:organization";
    "update:organization": "update:organization";
    "delete:organization": "delete:organization";
    "create:organization": "create:organization";
}>;
export type OrganizationAction = z.infer<typeof OrganizationActionSchema>;
export declare const OrganizationCodeSchema: z.ZodString;
export declare const OrganizationNameSchema: z.ZodString;
/** Mirrors the DB check `ck_org_user_username_format`: lowercase, 3-31 chars, no ':' or '@'. */
export declare const OWNER_USERNAME_PATTERN: RegExp;
/**
 * Turn a free-form name or email local part into a valid username handle
 * ("John Doe" -> "john-doe"). Returns "" when nothing usable is left.
 */
export declare function toOwnerUsername(raw: string): string;
export declare const CreateOrganizationSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    stateId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    defaultCurrency: z.ZodString;
    timezone: z.ZodOptional<z.ZodString>;
    ownerUsername: z.ZodString;
}, z.core.$strip>;
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationSchema>;
export declare const UpdateOrganizationSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    stateId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    defaultCurrency: z.ZodOptional<z.ZodString>;
    timezone: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type UpdateOrganizationInput = z.infer<typeof UpdateOrganizationSchema>;
export declare const OrganizationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    status: z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>;
    countryCode: z.ZodNullable<z.ZodString>;
    stateId: z.ZodNullable<z.ZodString>;
    defaultCurrency: z.ZodString;
    timezone: z.ZodString;
}, z.core.$strip>;
export type OrganizationDto = z.infer<typeof OrganizationDtoSchema>;
export declare const OrganizationCursorOptionSchema: z.ZodObject<{
    id: z.ZodString;
    label: z.ZodString;
}, z.core.$strip>;
export type OrganizationCursorOption = z.infer<typeof OrganizationCursorOptionSchema>;
export declare const OrganizationCursorListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        label: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type OrganizationCursorListResponse = z.infer<typeof OrganizationCursorListResponseSchema>;
export declare const OrganizationOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        status: z.ZodEnum<{
            closed: "closed";
            active: "active";
            suspended: "suspended";
        }>;
        countryCode: z.ZodNullable<z.ZodString>;
        stateId: z.ZodNullable<z.ZodString>;
        defaultCurrency: z.ZodString;
        timezone: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
    totalPages: z.ZodNumber;
}, z.core.$strip>;
export type OrganizationOffsetListResponse = z.infer<typeof OrganizationOffsetListResponseSchema>;
export declare const OrganizationCountResponseSchema: z.ZodObject<{
    count: z.ZodNumber;
}, z.core.$strip>;
export type OrganizationCountResponse = z.infer<typeof OrganizationCountResponseSchema>;
export declare const OrganizationListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>>;
}, z.core.$strip>;
export type OrganizationListQuery = z.infer<typeof OrganizationListQuerySchema>;
export declare const OrganizationOffsetListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>>;
    page: z.ZodDefault<z.ZodOptional<z.ZodCoercedNumber<unknown>>>;
    pageSize: z.ZodDefault<z.ZodOptional<z.ZodCoercedNumber<unknown>>>;
}, z.core.$strip>;
export type OrganizationOffsetListQuery = z.infer<typeof OrganizationOffsetListQuerySchema>;
export declare const OrganizationCursorListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodOptional<z.ZodCoercedNumber<unknown>>>;
}, z.core.$strip>;
export type OrganizationCursorListQuery = z.infer<typeof OrganizationCursorListQuerySchema>;
//# sourceMappingURL=schemas.d.ts.map