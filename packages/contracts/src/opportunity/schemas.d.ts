import { z } from "@avuny/zod";
export declare const OpportunityStageSchema: z.ZodEnum<{
    WON: "WON";
    LOST: "LOST";
    PROSPECTING: "PROSPECTING";
    QUALIFICATION: "QUALIFICATION";
    PROPOSAL: "PROPOSAL";
    NEGOTIATION: "NEGOTIATION";
}>;
export declare const OpportunityOpenStageSchema: z.ZodEnum<{
    PROSPECTING: "PROSPECTING";
    QUALIFICATION: "QUALIFICATION";
    PROPOSAL: "PROPOSAL";
    NEGOTIATION: "NEGOTIATION";
}>;
/**
 * Money on the wire is a digit string of minor units ("12500" = 125.00 in a
 * two-decimal currency) — the accounting/sales-order precedent. Never a
 * float, never negative (DEAL-R3). The DB stores it as bigint.
 */
export declare const OpportunityAmountMinorSchema: z.ZodString;
export declare const OpportunityCurrencyCodeSchema: z.ZodString;
/**
 * CreateOpportunitySchema — POST body (DEAL-R2, DEAL-R3, DEAL-R4).
 * Initial stage is always PROSPECTING (set by the service, never by the
 * client). `lead_id` is required and immutable after creation.
 */
export declare const CreateOpportunitySchema: z.ZodObject<{
    leadId: z.ZodString;
    ownerId: z.ZodString;
    title: z.ZodString;
    amountMinor: z.ZodDefault<z.ZodString>;
    currencyCode: z.ZodString;
    expectedCloseDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateOpportunityInput = z.infer<typeof CreateOpportunitySchema>;
/**
 * UpdateOpportunitySchema — PATCH body (DEAL-R6, DEAL-R2).
 * Deliberately has NO stage field and NO leadId field: stage changes only
 * through the lifecycle methods (advance / win / lose / reopen) and lead_id
 * is immutable. The schema is not `.strict()` — a stage/leadId key is
 * stripped by Zod — so DEAL-R6/DEAL-R2 enforcement (reject with
 * CRM_INVALID_TRANSITION, 409) lives in the opportunity service (P2),
 * which sees the raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export declare const UpdateOpportunitySchema: z.ZodObject<{
    ownerId: z.ZodOptional<z.ZodString>;
    title: z.ZodOptional<z.ZodString>;
    amountMinor: z.ZodOptional<z.ZodString>;
    currencyCode: z.ZodOptional<z.ZodString>;
    expectedCloseDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type UpdateOpportunityInput = z.infer<typeof UpdateOpportunitySchema>;
/** MoveStageSchema — POST .../advance body (DEAL-R5/R6). Any open stage. */
export declare const MoveStageSchema: z.ZodObject<{
    stage: z.ZodEnum<{
        PROSPECTING: "PROSPECTING";
        QUALIFICATION: "QUALIFICATION";
        PROPOSAL: "PROPOSAL";
        NEGOTIATION: "NEGOTIATION";
    }>;
}, z.core.$strip>;
export type MoveStageInput = z.infer<typeof MoveStageSchema>;
/** LoseOpportunitySchema — POST .../lose body (DEAL-R5). */
export declare const LoseOpportunitySchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type LoseOpportunityInput = z.infer<typeof LoseOpportunitySchema>;
export declare const OpportunityParamSchema: z.ZodObject<{
    opportunityId: z.ZodString;
}, z.core.$strip>;
export type OpportunityParam = z.infer<typeof OpportunityParamSchema>;
export declare const OpportunityOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    stage: z.ZodOptional<z.ZodEnum<{
        WON: "WON";
        LOST: "LOST";
        PROSPECTING: "PROSPECTING";
        QUALIFICATION: "QUALIFICATION";
        PROPOSAL: "PROPOSAL";
        NEGOTIATION: "NEGOTIATION";
    }>>;
    ownerId: z.ZodOptional<z.ZodString>;
    leadId: z.ZodOptional<z.ZodString>;
    partyId: z.ZodOptional<z.ZodString>;
    closeFrom: z.ZodOptional<z.ZodString>;
    closeTo: z.ZodOptional<z.ZodString>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
}, z.core.$strip>;
export type OpportunityOffsetListQuery = z.infer<typeof OpportunityOffsetListQuerySchema>;
/** Cursor-paginated `{ id, name }` options for reusable selectors (Party A7 pattern). */
export declare const OpportunityOptionsSchema: z.ZodObject<{
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
    search: z.ZodPipe<z.ZodOptional<z.ZodString>, z.ZodTransform<string | undefined, string | undefined>>;
}, z.core.$strip>;
export type OpportunityOptionsQuery = z.infer<typeof OpportunityOptionsSchema>;
export declare const OpportunityOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type OpportunityOptionCursor = z.infer<typeof OpportunityOptionCursorSchema>;
export declare const OpportunityDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    leadId: z.ZodString;
    partyId: z.ZodNullable<z.ZodString>;
    ownerId: z.ZodString;
    title: z.ZodString;
    amountMinor: z.ZodString;
    currencyCode: z.ZodString;
    stage: z.ZodEnum<{
        WON: "WON";
        LOST: "LOST";
        PROSPECTING: "PROSPECTING";
        QUALIFICATION: "QUALIFICATION";
        PROPOSAL: "PROPOSAL";
        NEGOTIATION: "NEGOTIATION";
    }>;
    expectedCloseDate: z.ZodNullable<z.ZodString>;
    lostReason: z.ZodNullable<z.ZodString>;
    wonAt: z.ZodNullable<z.ZodString>;
    lostAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    deletedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type OpportunityDto = z.infer<typeof OpportunityDtoSchema>;
/** List rows are lighter than the detail DTO (no lost reason). */
export declare const OpportunityListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    amountMinor: z.ZodString;
    partyId: z.ZodNullable<z.ZodString>;
    title: z.ZodString;
    ownerId: z.ZodString;
    currencyCode: z.ZodString;
    leadId: z.ZodString;
    deletedAt: z.ZodNullable<z.ZodString>;
    expectedCloseDate: z.ZodNullable<z.ZodString>;
    stage: z.ZodEnum<{
        WON: "WON";
        LOST: "LOST";
        PROSPECTING: "PROSPECTING";
        QUALIFICATION: "QUALIFICATION";
        PROPOSAL: "PROPOSAL";
        NEGOTIATION: "NEGOTIATION";
    }>;
    wonAt: z.ZodNullable<z.ZodString>;
    lostAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type OpportunityListItemDto = z.infer<typeof OpportunityListItemDtoSchema>;
export declare const OpportunityOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        amountMinor: z.ZodString;
        partyId: z.ZodNullable<z.ZodString>;
        title: z.ZodString;
        ownerId: z.ZodString;
        currencyCode: z.ZodString;
        leadId: z.ZodString;
        deletedAt: z.ZodNullable<z.ZodString>;
        expectedCloseDate: z.ZodNullable<z.ZodString>;
        stage: z.ZodEnum<{
            WON: "WON";
            LOST: "LOST";
            PROSPECTING: "PROSPECTING";
            QUALIFICATION: "QUALIFICATION";
            PROPOSAL: "PROPOSAL";
            NEGOTIATION: "NEGOTIATION";
        }>;
        wonAt: z.ZodNullable<z.ZodString>;
        lostAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type OpportunityOffsetListResponse = z.infer<typeof OpportunityOffsetListResponseSchema>;
export declare const OpportunityOptionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
export type OpportunityOptionDto = z.infer<typeof OpportunityOptionDtoSchema>;
/** Soft-delete response: the id of the soft-deleted opportunity. */
export declare const DeleteOpportunityResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteOpportunityResponse = z.infer<typeof DeleteOpportunityResponseSchema>;
/**
 * Pipeline board data (SPEC §10): deals grouped by stage, sums grouped by
 * currency — never summed across currencies (DEAL-R3).
 */
export declare const PipelineStageSummarySchema: z.ZodObject<{
    stage: z.ZodEnum<{
        WON: "WON";
        LOST: "LOST";
        PROSPECTING: "PROSPECTING";
        QUALIFICATION: "QUALIFICATION";
        PROPOSAL: "PROPOSAL";
        NEGOTIATION: "NEGOTIATION";
    }>;
    count: z.ZodNumber;
    totals: z.ZodArray<z.ZodObject<{
        currencyCode: z.ZodString;
        amountMinor: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PipelineStageSummary = z.infer<typeof PipelineStageSummarySchema>;
export declare const PipelineResponseSchema: z.ZodObject<{
    stages: z.ZodArray<z.ZodObject<{
        stage: z.ZodEnum<{
            WON: "WON";
            LOST: "LOST";
            PROSPECTING: "PROSPECTING";
            QUALIFICATION: "QUALIFICATION";
            PROPOSAL: "PROPOSAL";
            NEGOTIATION: "NEGOTIATION";
        }>;
        count: z.ZodNumber;
        totals: z.ZodArray<z.ZodObject<{
            currencyCode: z.ZodString;
            amountMinor: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
        amountMinor: z.ZodString;
        partyId: z.ZodNullable<z.ZodString>;
        title: z.ZodString;
        ownerId: z.ZodString;
        currencyCode: z.ZodString;
        leadId: z.ZodString;
        deletedAt: z.ZodNullable<z.ZodString>;
        expectedCloseDate: z.ZodNullable<z.ZodString>;
        stage: z.ZodEnum<{
            WON: "WON";
            LOST: "LOST";
            PROSPECTING: "PROSPECTING";
            QUALIFICATION: "QUALIFICATION";
            PROPOSAL: "PROPOSAL";
            NEGOTIATION: "NEGOTIATION";
        }>;
        wonAt: z.ZodNullable<z.ZodString>;
        lostAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PipelineResponse = z.infer<typeof PipelineResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map