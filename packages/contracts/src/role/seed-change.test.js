import { describe, expect, it } from "vitest";
import { SYSTEM_ROLES } from "./system-roles.js";
import { applySeedChange, effectiveChange, renderSeedPatch, validateSeedChange, } from "./seed-change.js";
const team = SYSTEM_ROLES.find((r) => r.name === "Team manager");
const add = (resource, action) => ({
    op: "add",
    effect: "allow",
    resource,
    action,
    resourceId: "*",
});
const remove = (resource, action) => ({
    ...add(resource, action),
    op: "remove",
});
describe("seed change requests", () => {
    it("accepts a valid add and reports what the role gains", () => {
        const ops = [add("role", "update")];
        expect(validateSeedChange(team.statements, ops)).toEqual([]);
        const change = effectiveChange(team.statements, applySeedChange(team.statements, ops));
        expect(change.gained).toEqual(["role:update"]);
        expect(change.lost).toEqual([]);
    });
    it("flags keys the registry does not have, duplicates and missing removals", () => {
        const problems = validateSeedChange(team.statements, [
            add("nonsense", "read"),
            add("role", "read"),
            remove("role", "update"),
        ]);
        expect(problems.map((p) => p.code)).toEqual([
            "UNKNOWN_STATEMENT",
            "ALREADY_PRESENT",
            "NOT_PRESENT",
        ]);
    });
    it("reports lost permissions for a removal", () => {
        const after = applySeedChange(team.statements, [remove("role", "read")]);
        expect(effectiveChange(team.statements, after).lost).toEqual(["role:read"]);
    });
    it("does not change the code definition", () => {
        const before = JSON.stringify(team.statements);
        applySeedChange(team.statements, [add("role", "update")]);
        expect(JSON.stringify(team.statements)).toBe(before);
    });
    it("renders a patch with the changed lines and the full array", () => {
        const patch = renderSeedPatch(team, [
            add("role", "update"),
            remove("role", "read"),
        ]);
        expect(patch).toContain('+      allow("role", "update"),');
        expect(patch).toContain('-      allow("role", "read"),');
        expect(patch).toContain('role "Team manager"');
        expect(patch).toContain('  allow("organization_user", "*"),');
    });
});
