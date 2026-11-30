import { z } from "@avuny/zod";
/** Seed change requests for default role grants (A3-03). See role/seed-change.ts. */
export declare const PlatformSeedChangeErrorCode: {
    readonly ROLE_NOT_FOUND: "ROLE_NOT_FOUND";
    /** The operations fail validation against the registry or the role definition. */
    readonly CHANGE_INVALID: "CHANGE_INVALID";
    readonly REQUEST_NOT_FOUND: "REQUEST_NOT_FOUND";
    readonly REQUEST_CLOSED: "REQUEST_CLOSED";
};
export type PlatformSeedChangeErrorCode = (typeof PlatformSeedChangeErrorCode)[keyof typeof PlatformSeedChangeErrorCode];
export declare const PlatformStatementSchema: z.ZodObject<{
    effect: z.ZodEnum<{
        allow: "allow";
        deny: "deny";
    }>;
    resource: z.ZodString;
    action: z.ZodString;
    resourceId: z.ZodString;
}, z.core.$strip>;
export declare const PlatformRoleDefaultSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodString;
    statements: z.ZodArray<z.ZodObject<{
        effect: z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const PlatformRoleDefaultsSchema: z.ZodObject<{
    roles: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        description: z.ZodString;
        statements: z.ZodArray<z.ZodObject<{
            effect: z.ZodEnum<{
                allow: "allow";
                deny: "deny";
            }>;
            resource: z.ZodString;
            action: z.ZodString;
            resourceId: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformRoleDefaults = z.infer<typeof PlatformRoleDefaultsSchema>;
export declare const PlatformCreateSeedChangeSchema: z.ZodObject<{
    roleName: z.ZodString;
    title: z.ZodString;
    reason: z.ZodString;
    ops: z.ZodArray<z.ZodObject<{
        op: z.ZodEnum<{
            remove: "remove";
            add: "add";
        }>;
        effect: z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformCreateSeedChange = z.infer<typeof PlatformCreateSeedChangeSchema>;
export declare const PlatformSeedChangeSchema: z.ZodObject<{
    id: z.ZodString;
    roleName: z.ZodString;
    title: z.ZodString;
    reason: z.ZodString;
    status: z.ZodEnum<{
        exported: "exported";
        closed: "closed";
        open: "open";
    }>;
    ops: z.ZodArray<z.ZodObject<{
        op: z.ZodEnum<{
            remove: "remove";
            add: "add";
        }>;
        effect: z.ZodEnum<{
            allow: "allow";
            deny: "deny";
        }>;
        resource: z.ZodString;
        action: z.ZodString;
        resourceId: z.ZodDefault<z.ZodString>;
    }, z.core.$strip>>;
    gained: z.ZodArray<z.ZodString>;
    lost: z.ZodArray<z.ZodString>;
    problems: z.ZodArray<z.ZodString>;
    patch: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    exportedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformSeedChange = z.infer<typeof PlatformSeedChangeSchema>;
export declare const PlatformSeedChangesSchema: z.ZodObject<{
    requests: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        roleName: z.ZodString;
        title: z.ZodString;
        reason: z.ZodString;
        status: z.ZodEnum<{
            exported: "exported";
            closed: "closed";
            open: "open";
        }>;
        ops: z.ZodArray<z.ZodObject<{
            op: z.ZodEnum<{
                remove: "remove";
                add: "add";
            }>;
            effect: z.ZodEnum<{
                allow: "allow";
                deny: "deny";
            }>;
            resource: z.ZodString;
            action: z.ZodString;
            resourceId: z.ZodDefault<z.ZodString>;
        }, z.core.$strip>>;
        gained: z.ZodArray<z.ZodString>;
        lost: z.ZodArray<z.ZodString>;
        problems: z.ZodArray<z.ZodString>;
        patch: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        exportedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformSeedChanges = z.infer<typeof PlatformSeedChangesSchema>;
export declare const PlatformSeedChangeParamsSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
//# sourceMappingURL=seed-changes.d.ts.map