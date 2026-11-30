export declare const OPPORTUNITY_STAGES: readonly ["PROSPECTING", "QUALIFICATION", "PROPOSAL", "NEGOTIATION", "WON", "LOST"];
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];
/** The four non-terminal stages a deal moves between (SPEC §3.1). */
export declare const OPPORTUNITY_OPEN_STAGES: readonly ["PROSPECTING", "QUALIFICATION", "PROPOSAL", "NEGOTIATION"];
export type OpportunityOpenStage = (typeof OPPORTUNITY_OPEN_STAGES)[number];
/** Stages from which a deal may be won or lost (SPEC §3.1, DEAL-R5). */
export declare const OPPORTUNITY_CLOSABLE_STAGE: "NEGOTIATION";
export declare const OPPORTUNITY_AUDIT_EVENTS: {
    readonly CREATED: "opportunity.created";
    readonly UPDATED: "opportunity.updated";
    readonly ADVANCED: "opportunity.advanced";
    readonly WON: "opportunity.won";
    readonly LOST: "opportunity.lost";
    readonly REOPENED: "opportunity.reopened";
    readonly DELETED: "opportunity.deleted";
};
export declare const OPPORTUNITY_TITLE_MIN_LENGTH = 1;
export declare const OPPORTUNITY_TITLE_MAX_LENGTH = 150;
export declare const OPPORTUNITY_LOST_REASON_MAX_LENGTH = 500;
export declare const OPPORTUNITY_CURRENCY_CODE_LENGTH = 3;
/** Wire amounts are digit strings of at most 15 digits (accounting precedent). */
export declare const OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS = 15;
/** ISO 4217 code: exactly three uppercase letters. */
export declare const OPPORTUNITY_CURRENCY_CODE_REGEX: RegExp;
export declare const OPPORTUNITY_DEFAULT_PAGE = 1;
export declare const OPPORTUNITY_DEFAULT_PAGE_SIZE = 20;
export declare const OPPORTUNITY_MAX_PAGE_SIZE = 100;
export declare const OPPORTUNITY_SEARCH_MAX_LENGTH = 100;
export declare const OPPORTUNITY_OPTION_DEFAULT_LIMIT = 20;
export declare const OPPORTUNITY_OPTION_MAX_LIMIT = 50;
//# sourceMappingURL=constants.d.ts.map