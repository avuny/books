/** Header text as compared by matching and fingerprints: trim, lower, strip BOM, collapse spaces, `_ - .` as space. */
export declare function normalizeHeader(h: string): string;
/** Same latin text without diacritics. Arabic is left alone. */
export declare function foldLatin(s: string): string;
/** Sorted normalized headers joined; stable regardless of column order. FNV-1a 64-bit as hex (not a security hash). */
export declare function headerFingerprint(headers: readonly string[]): string;
/** How many headers differ between two files (symmetric difference). Used to offer a saved template (within 2). */
export declare function headerDistance(a: readonly string[], b: readonly string[]): number;
//# sourceMappingURL=fingerprint.d.ts.map