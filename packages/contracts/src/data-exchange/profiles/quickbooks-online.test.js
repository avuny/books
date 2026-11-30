import { describe, expect, it } from "vitest";
import { QUICKBOOKS_CONFIRMED_TYPES, QUICKBOOKS_ONLINE_PROFILE as P, checkQuickBooksContact, checkQuickBooksProduct, quickBooksCategoryPath, splitForImport, } from "./index.js";
/** SYNTHETIC rows written from the documentation. They are not QuickBooks sample files. */
describe("QuickBooks Online profile", () => {
    it("states its provenance and never claims a real sample", () => {
        expect(P.fixtureOrigin).toBe("synthetic-from-documentation");
        expect(P.sources.length).toBeGreaterThan(2);
        for (const s of P.sources)
            expect(s.url).toMatch(/^https:\/\/quickbooks\.intuit\.com\//);
    });
    it("marks a header as seen only where an official example table shows it", () => {
        const seen = P.entities.accounting.fields.filter((f) => f.headerSeen === "sample").map((f) => f.name);
        expect(seen).toEqual(["Account Number", "Account Name", "Type", "Detail Type"]);
        for (const e of ["customer", "vendor", "item"]) {
            expect(P.entities[e].fields.every((f) => f.headerSeen === "documentation")).toBe(true);
        }
    });
    it("maps only the three confirmed account types", () => {
        expect(QUICKBOOKS_CONFIRMED_TYPES).toEqual({ "Cash and cash equivalents": "ASSET", Income: "REVENUE", "Cost of Sales": "EXPENSE" });
    });
    it("warns on documented contact limits and dropped currency", () => {
        const codes = checkQuickBooksContact({ displayName: "Acme: \"North\"", email: "not an email", phone: "1".repeat(22), taxNumber: "x".repeat(21), currency: "EGP" }, "vendor").map((x) => `${x.code}:${x.field}`);
        expect(codes).toEqual(expect.arrayContaining([
            "COMPAT_VALUE_APPROXIMATED:displayName",
            "COMPAT_VALUE_APPROXIMATED:email",
            "COMPAT_VALUE_APPROXIMATED:phone",
            "COMPAT_VALUE_APPROXIMATED:taxNumber",
            "COMPAT_FIELD_DROPPED:currency",
        ]));
        expect(checkQuickBooksContact({ displayName: "شركة النور", email: "a@b.co" }, "customer")).toEqual([]);
    });
    it("warns on product limits, deep categories and fields with no equivalent", () => {
        const w = checkQuickBooksProduct({ name: "x".repeat(513), sku: "s".repeat(101), isBatchTracked: true, inventoryValuationMethod: "fifo" }, ["a", "b", "c", "d", "e"]);
        expect(w.map((x) => x.field)).toEqual(["name", "sku", "category", "isBatchTracked", "inventoryValuationMethod"]);
        expect(checkQuickBooksProduct({ name: "Pen" })).toEqual([]);
    });
    it("writes category paths and splits files at 1,000 rows", () => {
        expect(quickBooksCategoryPath(["Clothing", "Jackets"])).toBe("Clothing:Jackets");
        expect(quickBooksCategoryPath(["a", "b", "c", "d", "e"])).toBe("a:b:c:d");
        const parts = splitForImport(Array.from({ length: 2500 }, (_, i) => i), P.entities.item.maxRowsPerFile);
        expect(parts.map((x) => x.length)).toEqual([1000, 1000, 500]);
    });
});
