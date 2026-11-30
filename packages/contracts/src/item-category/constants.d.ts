export declare const ITEM_CATEGORY_NAME_MIN_LENGTH = 1;
export declare const ITEM_CATEGORY_NAME_MAX_LENGTH = 100;
export declare const ITEM_CATEGORY_DESCRIPTION_MAX_LENGTH = 500;
/** Deepest allowed nesting (root = depth 1). Service-enforced; keeps tree queries cheap. */
export declare const ITEM_CATEGORY_MAX_DEPTH = 8;
export declare const ITEM_CATEGORY_SEARCH_MAX_LENGTH = 100;
export declare const ITEM_CATEGORY_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const ITEM_CATEGORY_LIST_MAX_PAGE_SIZE = 100;
export declare const ITEM_CATEGORY_AUDIT_EVENTS: {
    readonly CREATED: "item_category.created";
    readonly UPDATED: "item_category.updated";
    readonly DELETED: "item_category.deleted";
};
export type ItemCategoryAuditEvent = (typeof ITEM_CATEGORY_AUDIT_EVENTS)[keyof typeof ITEM_CATEGORY_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map