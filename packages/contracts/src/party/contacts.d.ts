/**
 * Pure contact helpers shared by server rules, Zod refinements, and web forms.
 */
/** Normalized lowercase and trimmed comparison key for emails. */
export declare function emailKey(email: string): string;
/** Returns the 0-based index of every entry whose email key appeared earlier in the collection. */
export declare function findDuplicateEmailIndexes(entries: readonly {
    email: string;
}[]): number[];
/** Counts how many entries have `isPrimary === true`. */
export declare function countPrimaries(entries: readonly {
    isPrimary?: boolean;
}[]): number;
/** Returns true if the collection is empty OR has exactly one primary entry. */
export declare function hasExactlyOnePrimary(entries: readonly {
    isPrimary?: boolean;
}[]): boolean;
/** Finds repeated non-undefined IDs inside an update collection. */
export declare function findDuplicateIds(entries: readonly {
    id?: string | null;
}[]): string[];
//# sourceMappingURL=contacts.d.ts.map