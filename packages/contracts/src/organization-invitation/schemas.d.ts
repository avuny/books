import { z } from "@avuny/zod";
export declare const InvitationStatusSchema: z.ZodEnum<{
    revoked: "revoked";
    accepted: "accepted";
    declined: "declined";
    expired: "expired";
    pending: "pending";
}>;
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;
/**
 * Invite by identifier (email currently, extensible to phone/username).
 * The role the invitee will be assigned upon joining is required.
 */
export declare const CreateOrganizationInvitationSchema: z.ZodObject<{
    identifier: z.ZodString;
    roleId: z.ZodString;
}, z.core.$strip>;
export type CreateOrganizationInvitationInput = z.infer<typeof CreateOrganizationInvitationSchema>;
export declare const AcceptInvitationByTokenSchema: z.ZodObject<{
    token: z.ZodString;
}, z.core.$strip>;
export type AcceptInvitationByTokenInput = z.infer<typeof AcceptInvitationByTokenSchema>;
export declare const AcceptMyInvitationSchema: z.ZodOptional<z.ZodObject<{}, z.core.$strip>>;
export type AcceptMyInvitationInput = z.infer<typeof AcceptMyInvitationSchema>;
export declare const PreviewInvitationSchema: z.ZodObject<{
    token: z.ZodString;
}, z.core.$strip>;
/** `tokenHash` is never exposed. A pending invite past its expiry is shown as "expired". */
export declare const OrganizationInvitationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    identifier: z.ZodString;
    roleId: z.ZodNullable<z.ZodString>;
    inviteeUserId: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        revoked: "revoked";
        accepted: "accepted";
        declined: "declined";
        expired: "expired";
        pending: "pending";
    }>;
    invitedBy: z.ZodString;
    expiresAt: z.ZodString;
    respondedAt: z.ZodNullable<z.ZodString>;
    acceptedOrgUserId: z.ZodNullable<z.ZodString>;
    sendCount: z.ZodNumber;
    lastSentAt: z.ZodString;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type OrganizationInvitationDto = z.infer<typeof OrganizationInvitationDtoSchema>;
/** What the sign-up / accept page shows for a token. */
export declare const InvitationPreviewDtoSchema: z.ZodObject<{
    orgCode: z.ZodString;
    orgName: z.ZodString;
    identifier: z.ZodString;
    roleId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    roleName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    expiresAt: z.ZodString;
}, z.core.$strip>;
export type InvitationPreviewDto = z.infer<typeof InvitationPreviewDtoSchema>;
/** One row of the invitee's inbox. */
export declare const MyInvitationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    org: z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>;
    identifier: z.ZodString;
    roleId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    roleName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    expiresAt: z.ZodString;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type MyInvitationDto = z.infer<typeof MyInvitationDtoSchema>;
export declare const MyInvitationListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        org: z.ZodObject<{
            id: z.ZodString;
            code: z.ZodString;
            name: z.ZodString;
        }, z.core.$strip>;
        identifier: z.ZodString;
        roleId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        roleName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        expiresAt: z.ZodString;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const AcceptInvitationResponseSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    userId: z.ZodString;
    username: z.ZodString;
    isActive: z.ZodBoolean;
    primaryIdentifier: z.ZodNullable<z.ZodObject<{
        type: z.ZodEnum<{
            email: "email";
            phone: "phone";
            username: "username";
        }>;
        value: z.ZodString;
    }, z.core.$strip>>;
    lastAccessedAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export declare const OrganizationInvitationOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        revoked: "revoked";
        accepted: "accepted";
        declined: "declined";
        expired: "expired";
        pending: "pending";
    }>>;
}, z.core.$strip>;
export type OrganizationInvitationOffsetListQuery = z.infer<typeof OrganizationInvitationOffsetListQuerySchema>;
export declare const OrganizationInvitationOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        identifier: z.ZodString;
        roleId: z.ZodNullable<z.ZodString>;
        inviteeUserId: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            revoked: "revoked";
            accepted: "accepted";
            declined: "declined";
            expired: "expired";
            pending: "pending";
        }>;
        invitedBy: z.ZodString;
        expiresAt: z.ZodString;
        respondedAt: z.ZodNullable<z.ZodString>;
        acceptedOrgUserId: z.ZodNullable<z.ZodString>;
        sendCount: z.ZodNumber;
        lastSentAt: z.ZodString;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type OrganizationInvitationOffsetListResponse = z.infer<typeof OrganizationInvitationOffsetListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map