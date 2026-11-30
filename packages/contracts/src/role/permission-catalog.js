import { PERMISSION_WILDCARD } from "./constants.js";
import { MODULE_LIST, } from "../modules/index.js";
/** What the "create role" screen lets people pick, and what the server accepts. */
export const PERMISSION_CATALOG = MODULE_LIST.filter((m) => m.permissions.length > 0).map((m) => ({
    resource: m.key,
    actions: m.permissions,
    scopable: m.spec.scopable ?? false,
}));
/** Distinct resources, as a non-empty tuple (what z.enum needs). */
export const PERMISSION_RESOURCES = [
    ...new Set(PERMISSION_CATALOG.map((e) => e.resource)),
];
/** Distinct actions across all resources, as a non-empty tuple. */
export const PERMISSION_ACTIONS = [
    ...new Set(PERMISSION_CATALOG.flatMap((e) => e.actions)),
];
// ---------------------------------------------------------------------------
// Validation of untrusted statements (API input, seed definitions)
// ---------------------------------------------------------------------------
const byResource = new Map(PERMISSION_CATALOG.map((e) => [e.resource, e]));
const allActions = new Set(PERMISSION_CATALOG.flatMap((e) => e.actions));
/**
 * First statement that is not grantable, or null. Used by the API and by the seed script.
 * Takes plain strings on purpose: API input is untrusted. The database stores resource and
 * action as plain text, so this is what checks them, and their pairing.
 */
export function findInvalidStatement(statements) {
    for (const [index, s] of statements.entries()) {
        const entry = byResource.get(s.resource);
        if (s.resource !== PERMISSION_WILDCARD && !entry)
            return { index, reason: "unknown_resource" };
        const actionOk = s.action === PERMISSION_WILDCARD ||
            (entry ? entry.actions.includes(s.action) : allActions.has(s.action));
        if (!actionOk)
            return { index, reason: "unknown_action" };
        if (s.resourceId !== PERMISSION_WILDCARD && !entry?.scopable)
            return { index, reason: "resource_id_not_allowed" };
    }
    return null;
}
