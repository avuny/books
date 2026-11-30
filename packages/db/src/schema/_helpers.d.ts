import { type SQL } from "drizzle-orm";
import { type AnyPgColumn } from "drizzle-orm/pg-core";
/**
 * SHARED COLUMNS & UTILS: the ONLY cross-cutting file of the schema.
 * Enums and jsonb types are NOT here; each lives in the table file that owns it.
 */
export declare const pk: (name?: string) => import("drizzle-orm").IsPrimaryKey<import("drizzle-orm").NotNull<import("drizzle-orm").HasDefault<import("drizzle-orm/pg-core").PgUUIDBuilderInitial<string>>>>;
export declare const timestamptz: (name: string) => import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>;
export declare const createdAt: () => import("drizzle-orm").HasDefault<import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>>>;
export declare const updatedAt: () => import("drizzle-orm").HasDefault<import("drizzle-orm").HasDefault<import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>>>>;
/** Spread into a table: `...timestamps()` */
export declare const timestamps: () => {
    createdAt: import("drizzle-orm").HasDefault<import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>>>;
    updatedAt: import("drizzle-orm").HasDefault<import("drizzle-orm").HasDefault<import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>>>>;
};
/** Spread into a table: `...softDelete()` (nullable `deleted_at`). */
export declare const softDelete: () => {
    deletedAt: import("drizzle-orm/pg-core").PgTimestampBuilderInitial<string>;
};
export declare const money: (name: string) => import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgBigInt53BuilderInitial<string>>;
export declare const currency: (name?: string) => import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgCharBuilderInitial<string, [string, ...string[]], 3>>;
export declare const quantity: (name: string) => import("drizzle-orm/pg-core").PgNumericBuilderInitial<string>;
export declare const conversionFactor: (name?: string) => import("drizzle-orm").NotNull<import("drizzle-orm/pg-core").PgNumericBuilderInitial<string>>;
/**
 * Value is already trimmed + lowercase and not empty.
 * btrim() strips spaces only, so still trim other whitespace app-side.
 */
export declare const isNormalized: (col: AnyPgColumn) => SQL;
/**
 * `col ~ 'pattern'` with the pattern inlined (check constraints cannot use bind
 * params). Single quotes are escaped, but pass constants only, never user input.
 */
export declare const matchesRegex: (col: AnyPgColumn, pattern: string) => SQL;
export declare const lengthBetween: (col: AnyPgColumn, min: number, max: number) => SQL;
/** Per-organization sign-in handle: lowercase, 3-31 chars, no ':' or '@'. */
export declare const USERNAME_PATTERN = "^[a-z0-9][a-z0-9._-]{2,30}$";
export declare const isUsername: (col: AnyPgColumn) => SQL;
/** ISO-4217 alphabetic code: three uppercase letters. */
export declare const CURRENCY_PATTERN = "^[A-Z]{3}$";
export declare const isCurrency: (col: AnyPgColumn) => SQL;
//# sourceMappingURL=_helpers.d.ts.map