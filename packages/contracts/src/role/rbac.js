import { PERMISSION_CONCRETE_TOKEN_PATTERN, PERMISSION_WILDCARD, } from "./constants.js";
const W = PERMISSION_WILDCARD;
const tokenMatches = (granted, requested) => granted === W || granted === requested;
const idMatches = (granted, requested) => granted === W || (requested !== undefined && granted === requested);
export function appliesTo(s, req) {
    return (tokenMatches(s.resource, req.resource) &&
        tokenMatches(s.action, req.action) &&
        idMatches(s.resourceId, req.resourceId));
}
/** Deny wins; otherwise any applicable allow grants; otherwise denied. */
export function evaluate(statements, req) {
    let allowed = false;
    for (const s of statements) {
        if (!appliesTo(s, req))
            continue;
        if (s.effect === "deny")
            return false;
        allowed = true;
    }
    return allowed;
}
export function parsePermissionKey(key) {
    const parts = key.split(":");
    const action = parts[0];
    const resource = parts[1]?.replace(/-/g, "_");
    if (parts.length !== 2 ||
        !action ||
        !resource ||
        !PERMISSION_CONCRETE_TOKEN_PATTERN.test(action) ||
        !PERMISSION_CONCRETE_TOKEN_PATTERN.test(resource))
        throw new Error(`Invalid permission key "${key}" (expected "action:resource")`);
    return { action, resource };
}
export function canAccess(eff, req) {
    if (eff.kind === "owner")
        return true;
    if (eff.kind === "none")
        return false;
    return evaluate(eff.statements, req);
}
/** `hasPermission(snapshot, "read:organization-user")` for sidebars and buttons. */
export function hasPermission(snapshot, key, resourceId) {
    if (snapshot.isOwner)
        return true;
    const { action, resource } = parsePermissionKey(key);
    return evaluate(snapshot.statements, { action, resource, resourceId });
}
/**
 * Privilege-escalation guard: may someone holding `actor` hand out `granted`?
 * Every ALLOW statement of the role must itself be allowed for the actor. Wildcards are
 * compared literally: a statement on resource '*' needs an actor statement on '*'.
 * (Conservative approximation: denies inside `granted` never block, they only restrict.)
 */
export function grantsAll(actor, granted) {
    if (actor.kind === "owner")
        return true;
    if (actor.kind === "none")
        return false;
    return granted
        .filter((s) => s.effect === "allow")
        .every((s) => evaluate(actor.statements, {
        resource: s.resource,
        action: s.action,
        resourceId: s.resourceId,
    }));
}
