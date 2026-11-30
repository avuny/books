import { z } from "@avuny/zod";
export declare const LeadStatusSchema: z.ZodEnum<{
    QUALIFIED: "QUALIFIED";
    CONVERTED: "CONVERTED";
    DISQUALIFIED: "DISQUALIFIED";
    NEW: "NEW";
    CONTACTED: "CONTACTED";
}>;
export declare const LeadSourceSchema: z.ZodEnum<{
    OTHER: "OTHER";
    WEBSITE: "WEBSITE";
    REFERRAL: "REFERRAL";
    WALK_IN: "WALK_IN";
    PHONE: "PHONE";
    SOCIAL: "SOCIAL";
    EVENT: "EVENT";
}>;
/**
 * CreateLeadSchema — POST body (LEAD-R2, LEAD-R3).
 * Initial status is always NEW (set by the service, never by the client).
 * No contact channel is required at creation; the qualification bar
 * (LEAD-R4: name + email or phone) is enforced by qualifyLead, not here.
 */
export declare const CreateLeadSchema: z.ZodObject<{
    ownerId: z.ZodString;
    companyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    contactName: z.ZodString;
    email: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    phone: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    source: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        WEBSITE: "WEBSITE";
        REFERRAL: "REFERRAL";
        WALK_IN: "WALK_IN";
        PHONE: "PHONE";
        SOCIAL: "SOCIAL";
        EVENT: "EVENT";
    }>>>;
}, z.core.$strip>;
export type CreateLeadInput = z.infer<typeof CreateLeadSchema>;
/**
 * UpdateLeadSchema — PATCH body (LEAD-R7).
 * Deliberately has NO status field: status changes only through the lifecycle
 * methods (qualify / disqualify / convert / reopen). The schema is not
 * `.strict()` — a status key is stripped by Zod — so LEAD-R7 enforcement
 * (reject with CRM_INVALID_TRANSITION, 409) lives in the lead service (P2),
 * which sees the raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export declare const UpdateLeadSchema: z.ZodObject<{
    ownerId: z.ZodOptional<z.ZodString>;
    companyName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    contactName: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    phone: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    source: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        WEBSITE: "WEBSITE";
        REFERRAL: "REFERRAL";
        WALK_IN: "WALK_IN";
        PHONE: "PHONE";
        SOCIAL: "SOCIAL";
        EVENT: "EVENT";
    }>>>;
}, z.core.$strip>;
export type UpdateLeadInput = z.infer<typeof UpdateLeadSchema>;
/** DisqualifyLeadSchema — POST .../disqualify body (LEAD-R6). */
export declare const DisqualifyLeadSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type DisqualifyLeadInput = z.infer<typeof DisqualifyLeadSchema>;
export declare const LeadParamSchema: z.ZodObject<{
    leadId: z.ZodString;
}, z.core.$strip>;
export type LeadParam = z.infer<typeof LeadParamSchema>;
export declare const LeadOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        QUALIFIED: "QUALIFIED";
        CONVERTED: "CONVERTED";
        DISQUALIFIED: "DISQUALIFIED";
        NEW: "NEW";
        CONTACTED: "CONTACTED";
    }>>;
    ownerId: z.ZodOptional<z.ZodString>;
    source: z.ZodOptional<z.ZodEnum<{
        OTHER: "OTHER";
        WEBSITE: "WEBSITE";
        REFERRAL: "REFERRAL";
        WALK_IN: "WALK_IN";
        PHONE: "PHONE";
        SOCIAL: "SOCIAL";
        EVENT: "EVENT";
    }>>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
}, z.core.$strip>;
export type LeadOffsetListQuery = z.infer<typeof LeadOffsetListQuerySchema>;
/** Cursor-paginated `{ id, name }` options for reusable selectors (Party A7 pattern). */
export declare const LeadOptionsSchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
}, z.core.$strip>;
export type LeadOptionsQuery = z.infer<typeof LeadOptionsSchema>;
export declare const LeadOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type LeadOptionCursor = z.infer<typeof LeadOptionCursorSchema>;
export declare const LeadDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    ownerId: z.ZodString;
    companyName: z.ZodNullable<z.ZodString>;
    contactName: z.ZodString;
    email: z.ZodNullable<z.ZodString>;
    phone: z.ZodNullable<z.ZodString>;
    source: z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        WEBSITE: "WEBSITE";
        REFERRAL: "REFERRAL";
        WALK_IN: "WALK_IN";
        PHONE: "PHONE";
        SOCIAL: "SOCIAL";
        EVENT: "EVENT";
    }>>;
    status: z.ZodEnum<{
        QUALIFIED: "QUALIFIED";
        CONVERTED: "CONVERTED";
        DISQUALIFIED: "DISQUALIFIED";
        NEW: "NEW";
        CONTACTED: "CONTACTED";
    }>;
    disqualifiedReason: z.ZodNullable<z.ZodString>;
    convertedPartyId: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    deletedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type LeadDto = z.infer<typeof LeadDtoSchema>;
/** List rows are lighter than the detail DTO (no disqualify reason). */
export declare const LeadListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    status: z.ZodEnum<{
        QUALIFIED: "QUALIFIED";
        CONVERTED: "CONVERTED";
        DISQUALIFIED: "DISQUALIFIED";
        NEW: "NEW";
        CONTACTED: "CONTACTED";
    }>;
    source: z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        WEBSITE: "WEBSITE";
        REFERRAL: "REFERRAL";
        WALK_IN: "WALK_IN";
        PHONE: "PHONE";
        SOCIAL: "SOCIAL";
        EVENT: "EVENT";
    }>>;
    ownerId: z.ZodString;
    email: z.ZodNullable<z.ZodString>;
    phone: z.ZodNullable<z.ZodString>;
    companyName: z.ZodNullable<z.ZodString>;
    contactName: z.ZodString;
    convertedPartyId: z.ZodNullable<z.ZodString>;
    deletedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type LeadListItemDto = z.infer<typeof LeadListItemDtoSchema>;
export declare const LeadOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        status: z.ZodEnum<{
            QUALIFIED: "QUALIFIED";
            CONVERTED: "CONVERTED";
            DISQUALIFIED: "DISQUALIFIED";
            NEW: "NEW";
            CONTACTED: "CONTACTED";
        }>;
        source: z.ZodNullable<z.ZodEnum<{
            OTHER: "OTHER";
            WEBSITE: "WEBSITE";
            REFERRAL: "REFERRAL";
            WALK_IN: "WALK_IN";
            PHONE: "PHONE";
            SOCIAL: "SOCIAL";
            EVENT: "EVENT";
        }>>;
        ownerId: z.ZodString;
        email: z.ZodNullable<z.ZodString>;
        phone: z.ZodNullable<z.ZodString>;
        companyName: z.ZodNullable<z.ZodString>;
        contactName: z.ZodString;
        convertedPartyId: z.ZodNullable<z.ZodString>;
        deletedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type LeadOffsetListResponse = z.infer<typeof LeadOffsetListResponseSchema>;
export declare const LeadOptionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
export type LeadOptionDto = z.infer<typeof LeadOptionDtoSchema>;
/** Soft-delete response: the id of the soft-deleted lead. */
export declare const DeleteLeadResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteLeadResponse = z.infer<typeof DeleteLeadResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map