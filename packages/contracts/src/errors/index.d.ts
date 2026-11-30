import { z } from "@avuny/zod";
export declare const apiErrorSchema: z.ZodObject<{
    success: z.ZodLiteral<false>;
    type: z.ZodString;
    code: z.ZodString;
    message: z.ZodString;
}, z.core.$strip>;
export declare const apiValidationIssueSchema: z.ZodObject<{
    path: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
    code: z.ZodString;
    message: z.ZodString;
}, z.core.$strip>;
export declare const apiValidationErrorSchema: z.ZodObject<{
    success: z.ZodLiteral<false>;
    message: z.ZodString;
    type: z.ZodLiteral<"validation">;
    code: z.ZodLiteral<"VALIDATION_ERROR">;
    errors: z.ZodArray<z.ZodObject<{
        path: z.ZodArray<z.ZodUnion<readonly [z.ZodString, z.ZodNumber]>>;
        code: z.ZodString;
        message: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiValidationIssue = z.infer<typeof apiValidationIssueSchema>;
export type ApiValidationError = z.infer<typeof apiValidationErrorSchema>;
//# sourceMappingURL=index.d.ts.map