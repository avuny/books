/**
 * Compatibility profiles (export.md section 5, interoperability.md section 3). A profile is data
 * plus provenance. It never claims more than the vendor documentation or a real sample file showed:
 * every field says whether its header text was seen in a vendor file or only named in the
 * documentation, and `fixtures` are synthetic unless a profile says a real sample was used.
 */
export type SupportLevel = "FULL" | "PARTIAL" | "BEST_EFFORT" | "UNSUPPORTED";
export type CompatCode = "COMPAT_FIELD_DROPPED" | "COMPAT_RECORD_OMITTED" | "COMPAT_VALUE_APPROXIMATED";
export interface ProfileSource {
    title: string;
    url: string;
    /** Date the page was read, YYYY-MM-DD. */
    readOn: string;
}
export interface ProfileField {
    /** The name as the vendor documentation words it. */
    name: string;
    /** Our target field key, or null when we have nowhere to put it. */
    target: string | null;
    required?: boolean;
    maxLength?: number;
    /**
     * "sample" = the exact header text appears in a vendor sample or an official example table.
     * "vendor-table" = the header text is in a vendor's own field mapping table (for example Zoho's
     * migration page lists the Zoho import fields and the QuickBooks report columns side by side).
     * "documentation" = the field is named in documentation but the column header text is not confirmed.
     */
    headerSeen: "sample" | "vendor-table" | "documentation";
    note?: string;
}
export interface ProfileEntity {
    supportLevel: SupportLevel;
    fields: readonly ProfileField[];
    /** Limits stated by the vendor, in words. */
    limits: readonly string[];
    notes: readonly string[];
    /** Maximum rows per import file, when the vendor states one. */
    maxRowsPerFile?: number;
}
export interface CompatibilityProfile {
    system: "quickbooks" | "zoho" | "odoo";
    edition: string;
    version: string;
    verifiedOn: string;
    sources: readonly ProfileSource[];
    /** Fixtures for this profile are written by us from the documentation unless this says otherwise. */
    fixtureOrigin: "synthetic-from-documentation" | "vendor-sample";
    entities: Readonly<Record<string, ProfileEntity>>;
}
export interface CompatWarning {
    code: CompatCode;
    field: string;
    message: string;
}
//# sourceMappingURL=types.d.ts.map