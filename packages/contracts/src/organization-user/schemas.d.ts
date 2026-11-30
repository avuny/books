import { z } from "@avuny/zod";
/** Internal enum – kept for ownership-transfer internals; NOT exposed on public DTOs. */
export declare const OrgMemberTypeSchema: z.ZodEnum<{
    owner: "owner";
    managed: "managed";
    portal: "portal";
}>;
export type OrgMemberType = z.infer<typeof OrgMemberTypeSchema>;
export declare const OrgStatusSchema: z.ZodEnum<{
    closed: "closed";
    active: "active";
    suspended: "suspended";
}>;
/** Lowercased + trimmed before validation, so "Sara " becomes "sara". */
export declare const OrganizationUsernameSchema: z.ZodString;
export declare const PrimaryIdentifierDtoSchema: z.ZodObject<{
    type: z.ZodEnum<{
        email: "email";
        phone: "phone";
        username: "username";
    }>;
    value: z.ZodString;
}, z.core.$strip>;
export type PrimaryIdentifierDto = z.infer<typeof PrimaryIdentifierDtoSchema>;
/** `type` is intentionally omitted – membership kind is determined by assigned roles. */
export declare const OrganizationUserDtoSchema: z.ZodObject<{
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
export type OrganizationUserDto = z.infer<typeof OrganizationUserDtoSchema>;
/** One row of the organization switcher. */
export declare const MyOrganizationDtoSchema: z.ZodObject<{
    membershipId: z.ZodString;
    orgId: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    orgStatus: z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>;
    lastAccessedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type MyOrganizationDto = z.infer<typeof MyOrganizationDtoSchema>;
export declare const MyOrganizationListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        membershipId: z.ZodString;
        orgId: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        orgStatus: z.ZodEnum<{
            closed: "closed";
            active: "active";
            suspended: "suspended";
        }>;
        lastAccessedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const TouchMembershipResponseSchema: z.ZodObject<{
    lastAccessedAt: z.ZodString;
}, z.core.$strip>;
export declare const UpdateOrganizationUserSchema: z.ZodObject<{
    username: z.ZodString;
}, z.core.$strip>;
export type UpdateOrganizationUserInput = z.infer<typeof UpdateOrganizationUserSchema>;
export declare const SetOrganizationUserStatusSchema: z.ZodObject<{
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type SetOrganizationUserStatusInput = z.infer<typeof SetOrganizationUserStatusSchema>;
/** Strict process: the owner must retype the organization code. */
export declare const TransferOrganizationOwnershipSchema: z.ZodObject<{
    newOwnerMemberId: z.ZodString;
    confirmCode: z.ZodString;
}, z.core.$strip>;
export type TransferOrganizationOwnershipInput = z.infer<typeof TransferOrganizationOwnershipSchema>;
export declare const OrganizationUserOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type OrganizationUserOffsetListQuery = z.infer<typeof OrganizationUserOffsetListQuerySchema>;
export declare const OrganizationUserOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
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
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type OrganizationUserOffsetListResponse = z.infer<typeof OrganizationUserOffsetListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map