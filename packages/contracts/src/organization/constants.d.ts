/**
 * Subdomain labels that must never become an organization code.
 */
export declare const RESERVED_ORGANIZATION_CODES: readonly ["www", "api", "app", "admin", "auth", "login", "dashboard", "static", "assets", "mail", "support", "help", "docs", "status"];
/**
 * Valid DNS label format: lowercase alphanumeric, hyphens allowed in the middle,
 * 3 to 31 characters, no double hyphens.
 */
export declare const ORGANIZATION_CODE_REGEX: RegExp;
export declare const ORGANIZATION_CODE_MIN_LENGTH: 3;
export declare const ORGANIZATION_CODE_MAX_LENGTH: 31;
export declare const ORGANIZATION_NAME_MIN_LENGTH: 1;
export declare const ORGANIZATION_NAME_MAX_LENGTH: 255;
export declare const DEFAULT_PAGE_SIZE: 20;
export declare const MAX_PAGE_SIZE: 100;
//# sourceMappingURL=constants.d.ts.map