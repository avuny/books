import { z } from "@avuny/zod";
import { type PermissionStatement } from "./rbac.js";
import type { SystemRoleDefinition } from "./system-roles.js";
/**
 * Seed change requests (A3-03, decision Q19b). The default grants of the built-in tenant roles
 * live in code (system-roles.ts) and the seed makes the database match. The admin app never edits
 * them live. A change request proposes add/remove operations against one role's code definition,
 * shows the diff and the effective permissions gained or lost, and exports a patch for the
 * registry. Nothing here touches production behavior: only a reviewed code change plus a seed
 * run does (PA-R15).
 */
export declare const SeedChangeOpSchema: z.ZodObject<{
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
}, z.core.$strip>;
export type SeedChangeOp = z.infer<typeof SeedChangeOpSchema>;
export type SeedChangeProblem = {
    code: "UNKNOWN_STATEMENT";
    index: number;
    reason: string;
} | {
    code: "ALREADY_PRESENT";
    index: number;
} | {
    code: "NOT_PRESENT";
    index: number;
};
/** Check the operations against the registry and the role's current definition. */
export declare function validateSeedChange(current: readonly PermissionStatement[], ops: readonly SeedChangeOp[]): SeedChangeProblem[];
/** The statements after the operations. Call validateSeedChange first. */
export declare function applySeedChange(current: readonly PermissionStatement[], ops: readonly SeedChangeOp[]): PermissionStatement[];
export interface EffectiveChange {
    /** "resource:action" pairs a role would hold after the change and does not hold now. */
    gained: string[];
    /** Pairs it holds now and would lose. These are only ever applied by a seed (PA-R15). */
    lost: string[];
}
/** Concrete (resource, action) pairs allowed at collection level, before versus after. */
export declare function effectiveChange(before: readonly PermissionStatement[], after: readonly PermissionStatement[]): EffectiveChange;
/** The line as written in system-roles.ts (allow()/deny() helpers, resourceId when narrowed). */
export declare function renderStatement(s: {
    effect: string;
    resource: string;
    action: string;
    resourceId: string;
}): string;
/**
 * Text a reviewer can apply to system-roles.ts: the changed lines, then the full statements array
 * the role should have afterwards. Pure; the admin app only shows and exports it.
 */
export declare function renderSeedPatch(role: Pick<SystemRoleDefinition, "name" | "statements">, ops: readonly SeedChangeOp[]): string;
//# sourceMappingURL=seed-change.d.ts.map