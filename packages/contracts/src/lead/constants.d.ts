export declare const LEAD_STATUSES: readonly ["NEW", "CONTACTED", "QUALIFIED", "DISQUALIFIED", "CONVERTED"];
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export declare const LEAD_SOURCES: readonly ["WEBSITE", "REFERRAL", "WALK_IN", "PHONE", "SOCIAL", "EVENT", "OTHER"];
export type LeadSource = (typeof LEAD_SOURCES)[number];
export declare const LEAD_AUDIT_EVENTS: {
    readonly CREATED: "lead.created";
    readonly UPDATED: "lead.updated";
    readonly QUALIFIED: "lead.qualified";
    readonly DISQUALIFIED: "lead.disqualified";
    readonly CONVERTED: "lead.converted";
    readonly REOPENED: "lead.reopened";
    readonly DELETED: "lead.deleted";
};
export declare const LEAD_COMPANY_NAME_MAX_LENGTH = 150;
export declare const LEAD_CONTACT_NAME_MIN_LENGTH = 1;
export declare const LEAD_CONTACT_NAME_MAX_LENGTH = 150;
export declare const LEAD_EMAIL_MAX_LENGTH = 254;
export declare const LEAD_PHONE_MIN_DIGITS = 3;
export declare const LEAD_PHONE_MAX_LENGTH = 32;
export declare const LEAD_DISQUALIFIED_REASON_MAX_LENGTH = 500;
export declare const LEAD_DEFAULT_PAGE = 1;
export declare const LEAD_DEFAULT_PAGE_SIZE = 20;
export declare const LEAD_MAX_PAGE_SIZE = 100;
export declare const LEAD_SEARCH_MAX_LENGTH = 100;
export declare const LEAD_OPTION_DEFAULT_LIMIT = 20;
export declare const LEAD_OPTION_MAX_LIMIT = 50;
//# sourceMappingURL=constants.d.ts.map