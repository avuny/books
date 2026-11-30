import { z } from "@avuny/zod";
/**
 * Identifier schema strictly accepting valid emails.
 * Normalizes values by trimming and lowercasing.
 */
export declare const IdentifierSchema: z.ZodString;
export declare const EmailSchema: z.ZodString;
/**
 * @avuny/contracts: shared by every `*-options` endpoint (new file, export it from the package index).
 *
 * A picker needs `{ id, name }` and a way to page, nothing else. Every module reuses these three
 * schemas, so the web helpers (useCursorOptions, AsyncComboboxField) never change per module.
 */
export declare const OPTION_LIST_DEFAULT_LIMIT = 20;
export declare const OPTION_LIST_MAX_LIMIT = 50;
export declare const OPTION_SEARCH_MAX_LENGTH = 100;
export declare const OptionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
}, z.core.$strip>;
export type OptionDto = z.infer<typeof OptionDtoSchema>;
export declare const OptionListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type OptionListQuery = z.infer<typeof OptionListQuerySchema>;
export declare const OptionListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type OptionListResponse = z.infer<typeof OptionListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map