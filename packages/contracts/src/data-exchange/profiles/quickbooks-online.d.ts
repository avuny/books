import type { CompatibilityProfile, CompatWarning } from "./types.js";
/**
 * QuickBooks Online, global help pages. Everything here comes from the pages in `sources`. The US
 * and global editions word some things differently (for example account types), so type names
 * outside the three seen in the official example table are NOT mapped here: they need a user map.
 */
export declare const QUICKBOOKS_ONLINE_PROFILE: CompatibilityProfile;
/** Checks one contact against the documented QuickBooks Online limits. Never changes the row. */
export declare function checkQuickBooksContact(row: Record<string, unknown>, role: "customer" | "vendor"): CompatWarning[];
/** Product and category path checks. `path` is the category chain from the root. */
export declare function checkQuickBooksProduct(row: Record<string, unknown>, path?: readonly string[]): CompatWarning[];
/** A category chain as QuickBooks writes it: `Clothing:Jackets`, up to four levels. */
export declare const quickBooksCategoryPath: (path: readonly string[]) => string;
/** Splits rows into files of at most `max` rows (1,000 for QuickBooks product and list imports). */
export declare function splitForImport<T>(rows: readonly T[], max: number): T[][];
/** The only type names the official example table confirms. Others need the user's value map. */
export declare const QUICKBOOKS_CONFIRMED_TYPES: Readonly<Record<string, string>>;
//# sourceMappingURL=quickbooks-online.d.ts.map