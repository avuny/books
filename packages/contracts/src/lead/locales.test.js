import { describe, expect, it } from "vitest";
import en from "./locales/en.json" with { type: "json" };
import ar from "./locales/ar.json" with { type: "json" };
import { LeadErrorCode } from "./errors.js";
function getLeafPaths(obj, prefix = "") {
    const paths = [];
    for (const [key, value] of Object.entries(obj)) {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        if (value !== null && typeof value === "object" && !Array.isArray(value)) {
            paths.push(...getLeafPaths(value, fullPath));
        }
        else {
            paths.push(fullPath);
        }
    }
    return paths;
}
function getValue(obj, path) {
    return path.split(".").reduce((acc, part) => {
        if (acc !== null && typeof acc === "object") {
            return acc[part];
        }
        return undefined;
    }, obj);
}
// This project uses single-brace interpolation ({name}), never {{name}}:
// the party copy of this test extracts {{x}} placeholders, which finds
// nothing and makes its parity check vacuous. Match single braces here.
function extractPlaceholders(text) {
    const matches = text.match(/\{([a-zA-Z0-9_-]+)\}/g) ?? [];
    return matches.sort();
}
describe("lead locales (CT-LOCALE, crm namespace)", () => {
    it("en.json and ar.json have identical keys", () => {
        const enKeys = getLeafPaths(en).sort();
        const arKeys = getLeafPaths(ar).sort();
        expect(enKeys).toEqual(arKeys);
    });
    it("every LeadErrorCode has a translation in errors.<CODE> in both en and ar", () => {
        for (const code of Object.values(LeadErrorCode)) {
            expect(en.errors[code]).toBeDefined();
            expect(ar.errors[code]).toBeDefined();
        }
    });
    it("placeholders match between en.json and ar.json", () => {
        const keys = getLeafPaths(en);
        for (const key of keys) {
            const enVal = getValue(en, key);
            const arVal = getValue(ar, key);
            if (typeof enVal === "string" && typeof arVal === "string") {
                const enPlaceholders = extractPlaceholders(enVal);
                const arPlaceholders = extractPlaceholders(arVal);
                expect(arPlaceholders).toEqual(enPlaceholders);
            }
        }
    });
    it("uses single-brace interpolation only (no {{...}} anywhere)", () => {
        for (const key of getLeafPaths(en)) {
            const val = getValue(en, key);
            if (typeof val === "string") {
                expect(val).not.toMatch(/\{\{/);
            }
        }
        for (const key of getLeafPaths(ar)) {
            const val = getValue(ar, key);
            if (typeof val === "string") {
                expect(val).not.toMatch(/\{\{/);
            }
        }
    });
});
