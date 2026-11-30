/**
 * SQL regex literals shared by the CHECK constraints that mirror D1 (identifier classification).
 * They are deliberately looser than the application validators (zod, libphonenumber-js):
 * the database only guarantees that a value cannot be stored under the wrong type, and it
 * never rejects a value the application accepts.
 */
export declare const EMAIL_RE: import("drizzle-orm").SQL<unknown>;
export declare const E164_RE: import("drizzle-orm").SQL<unknown>;
//# sourceMappingURL=identifier-patterns.d.ts.map