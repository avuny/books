import { z } from "@avuny/zod";
import { PERMISSION_CATALOG, findInvalidStatement, } from "./permission-catalog.js";
import { evaluate } from "./rbac.js";
/**
 * Seed change requests (A3-03, decision Q19b). The default grants of the built-in tenant roles
 * live in code (system-roles.ts) and the seed makes the database match. The admin app never edits
 * them live. A change request proposes add/remove operations against one role's code definition,
 * shows the diff and the effective permissions gained or lost, and exports a patch for the
 * registry. Nothing here touches production behavior: only a reviewed code change plus a seed
 * run does (PA-R15).
 */
export const SeedChangeOpSchema = z.object({
    op: z.enum(["add", "remove"]),
    effect: z.enum(["allow", "deny"]),
    resource: z.string().min(1),
    action: z.string().min(1),
    resourceId: z.string().min(1).default("*"),
});
const sameStatement = (a, b) => a.effect === b.effect &&
    a.resource === b.resource &&
    a.action === b.action &&
    a.resourceId === b.resourceId;
/** Check the operations against the registry and the role's current definition. */
export function validateSeedChange(current, ops) {
    const problems = [];
    const working = [...current];
    ops.forEach((op, index) => {
        if (op.op === "add") {
            const bad = findInvalidStatement([op]);
            if (bad) {
                problems.push({ code: "UNKNOWN_STATEMENT", index, reason: bad.reason });
                return;
            }
            if (working.some((s) => sameStatement(s, op))) {
                problems.push({ code: "ALREADY_PRESENT", index });
                return;
            }
            working.push({ ...op });
        }
        else {
            const at = working.findIndex((s) => sameStatement(s, op));
            if (at < 0) {
                problems.push({ code: "NOT_PRESENT", index });
                return;
            }
            working.splice(at, 1);
        }
    });
    return problems;
}
/** The statements after the operations. Call validateSeedChange first. */
export function applySeedChange(current, ops) {
    const working = [...current];
    for (const op of ops) {
        if (op.op === "add") {
            if (!working.some((s) => sameStatement(s, op)))
                working.push({ ...op });
        }
        else {
            const at = working.findIndex((s) => sameStatement(s, op));
            if (at >= 0)
                working.splice(at, 1);
        }
    }
    return working;
}
/** Concrete (resource, action) pairs allowed at collection level, before versus after. */
export function effectiveChange(before, after) {
    const gained = [];
    const lost = [];
    for (const entry of PERMISSION_CATALOG) {
        for (const action of entry.actions) {
            const req = {
                resource: entry.resource,
                action,
                resourceId: undefined,
            };
            const was = evaluate(before, req);
            const will = evaluate(after, req);
            if (!was && will)
                gained.push(`${entry.resource}:${action}`);
            if (was && !will)
                lost.push(`${entry.resource}:${action}`);
        }
    }
    return { gained, lost };
}
const quote = (s) => JSON.stringify(s);
/** The line as written in system-roles.ts (allow()/deny() helpers, resourceId when narrowed). */
export function renderStatement(s) {
    if (s.resourceId !== "*") {
        return `{ effect: ${quote(s.effect)}, resource: ${quote(s.resource)}, action: ${quote(s.action)}, resourceId: ${quote(s.resourceId)} },`;
    }
    return `${s.effect}(${quote(s.resource)}, ${quote(s.action)}),`;
}
/**
 * Text a reviewer can apply to system-roles.ts: the changed lines, then the full statements array
 * the role should have afterwards. Pure; the admin app only shows and exports it.
 */
export function renderSeedPatch(role, ops) {
    const before = role.statements;
    const after = applySeedChange(before, ops);
    const lines = [
        `# packages/contracts/src/role/system-roles.ts, role ${quote(role.name)}`,
        "# Edit the statements array, then run the roles seed. Review the removed lines first:",
        "# the seed deletes them from the role in every organization.",
        "",
    ];
    for (const op of ops) {
        lines.push(`${op.op === "add" ? "+" : "-"}      ${renderStatement(op)}`);
    }
    lines.push("", "# Statements after the change:", "statements: [");
    for (const s of after)
        lines.push(`  ${renderStatement(s)}`);
    lines.push("],");
    return lines.join("\n");
}
