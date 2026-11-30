import type { CompatibilityProfile, CompatWarning } from "./types.js";
/**
 * Zoho Books (US help). The field names come from Zoho's own "Migrate from QuickBooks Online"
 * page, which lists Zoho import fields next to the QuickBooks report columns. That page says which
 * Zoho fields are mandatory. It is a US page; other regions and editions can differ. Zoho does
 * not publish its sample files outside the product, so fixtures stay synthetic.
 */
export declare const ZOHO_BOOKS_PROFILE: CompatibilityProfile;
/** Mandatory-field and loss check for one row against the Zoho entity. Never changes the row. */
export declare function checkZohoRow(entity: "customer" | "vendor" | "item" | "accounting", row: Record<string, unknown>): CompatWarning[];
/** Zoho exports only the first 25,000 rows of a module; more needs the backup. */
export declare const ZOHO_EXPORT_ROW_CAP = 25000;
//# sourceMappingURL=zoho-books.d.ts.map