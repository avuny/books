import { describe, expect, it } from "vitest";
import { ZOHO_BOOKS_PROFILE as P, ZOHO_EXPORT_ROW_CAP, checkZohoRow } from "./index.js";
/** SYNTHETIC rows from the documentation, not Zoho sample files. */
describe("Zoho Books profile", () => {
    it("states provenance and uses only Zoho's own mapping table as header evidence", () => {
        expect(P.fixtureOrigin).toBe("synthetic-from-documentation");
        for (const e of Object.values(P.entities))
            for (const field of e.fields)
                expect(field.headerSeen).toBe("vendor-table");
        for (const s of P.sources)
            expect(s.url).toMatch(/^https:\/\/www\.zoho\.com\//);
    });
    it("lists the mandatory fields the page names", () => {
        const req = (k) => P.entities[k].fields.filter((x) => x.required).map((x) => x.name);
        expect(req("item")).toEqual(["Item Name", "Rate", "Purchase Rate", "Purchase Account"]);
        expect(req("vendor")).toEqual(["Vendor Display Name", "Currency Code"]);
        expect(req("accounting")).toEqual(["Account Name", "Account Type", "Currency"]);
    });
    it("maps opening stock columns to our opening stock fields", () => {
        const t = Object.fromEntries(P.entities.item.fields.map((x) => [x.name, x.target]));
        expect(t["Initial Stock"]).toBe("openingQuantity");
        expect(t["Initial Stock Rate"]).toBe("openingCost");
    });
    it("flags missing mandatory values and dropped fields", () => {
        expect(checkZohoRow("vendor", { displayName: "Nile Supply" }).map((x) => x.field)).toEqual(["currency"]);
        expect(checkZohoRow("vendor", { displayName: "Nile Supply", currency: "EGP" })).toEqual([]);
        const item = checkZohoRow("item", { name: "Pen", isBatchTracked: true, inventoryValuationMethod: "fifo" });
        expect(item.map((x) => x.field)).toEqual(["sellingPrice", "costPrice", "purchaseAccount", "isBatchTracked", "inventoryValuationMethod"]);
    });
    it("knows the export cap", () => {
        expect(ZOHO_EXPORT_ROW_CAP).toBe(25000);
    });
});
