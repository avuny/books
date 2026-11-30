import { describe, expect, it } from "vitest";
import en from "./locales/en.json" with { type: "json" };
import ar from "./locales/ar.json" with { type: "json" };
import { SupplierCreditNoteErrorCode } from "./errors.js";
function leafPaths(obj, prefix = "") {
    return Object.entries(obj).flatMap(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        return value !== null && typeof value === "object"
            ? leafPaths(value, path)
            : [path];
    });
}
const placeholders = (text) => (text.match(/\{[a-zA-Z0-9_-]+\}/g) ?? []).sort();
describe("supplier-credit-note locales", () => {
    it("en.json and ar.json have identical keys", () => {
        expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort());
    });
    it("every error code has a translation in both locales", () => {
        for (const code of Object.values(SupplierCreditNoteErrorCode)) {
            expect(en.errors[code]).toBeTruthy();
            expect(ar.errors[code]).toBeTruthy();
        }
    });
    it("uses single-brace placeholders that match across locales", () => {
        const flat = (o) => Object.fromEntries(leafPaths(o).map((p) => [p, p.split(".").reduce((a, k) => a[k], o)]));
        const e = flat(en);
        const a = flat(ar);
        for (const key of Object.keys(e)) {
            expect(e[key]).not.toMatch(/\{\{/);
            expect(placeholders(a[key])).toEqual(placeholders(e[key]));
        }
    });
});
