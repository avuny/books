import { describe, expect, it } from "vitest";
import en from "./locales/en.json" with { type: "json" };
import ar from "./locales/ar.json" with { type: "json" };
import { PERMISSION_CATALOG, parsePermissionKey } from "../role/index.js";
import { PRODUCT_MODULE_KEYS } from "../modules/product-modules.js";
import { DASHBOARD_WIDGET_IDS } from "./constants.js";
import { DashboardErrorCode } from "./errors.js";
import { DASHBOARD_WIDGETS, getDashboardWidget } from "./widgets.js";
const leafPaths = (obj, prefix = "") => Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === "object"
        ? leafPaths(value, path)
        : [path];
});
describe("dashboard widget registry", () => {
    it("has exactly one entry per widget id", () => {
        const ids = DASHBOARD_WIDGETS.map((w) => w.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect([...ids].sort()).toEqual([...DASHBOARD_WIDGET_IDS].sort());
    });
    it("every required permission key exists in the permission catalog", () => {
        for (const widget of DASHBOARD_WIDGETS) {
            expect(widget.access.keys.length).toBeGreaterThan(0);
            for (const key of [...widget.access.keys, ...(widget.access.extra ?? [])]) {
                const { resource, action } = parsePermissionKey(key);
                const entry = PERMISSION_CATALOG.find((e) => e.resource === resource);
                expect(entry, `${widget.id}: unknown resource in ${key}`).toBeTruthy();
                expect(entry?.actions, `${widget.id}: ${key} is not grantable`).toContain(action);
            }
        }
    });
    it("every widget names a real product module", () => {
        for (const widget of DASHBOARD_WIDGETS) {
            expect(PRODUCT_MODULE_KEYS).toContain(widget.product);
        }
    });
    it("composite widgets need all of their inputs (SPEC composite rule)", () => {
        expect(getDashboardWidget("stock_snapshot")?.access).toEqual({
            mode: "all",
            keys: ["read:item", "read:stock-movement"],
        });
    });
    it("no money widget is reachable with a document permission alone", () => {
        for (const id of [
            "income",
            "expenses",
            "net_profit",
            "cash_on_hand",
            "cash_breakdown",
            "stock_value",
        ]) {
            expect(getDashboardWidget(id)?.access).toEqual({
                mode: "all",
                keys: ["read:accounting"],
            });
        }
    });
});
describe("dashboard locales", () => {
    it("en and ar have identical keys", () => {
        expect(leafPaths(ar).sort()).toEqual(leafPaths(en).sort());
    });
    it("every error code and widget has a translation in both locales", () => {
        for (const code of Object.values(DashboardErrorCode)) {
            expect(en.errors[code]).toBeTruthy();
            expect(ar.errors[code]).toBeTruthy();
        }
        for (const id of DASHBOARD_WIDGET_IDS) {
            expect(en.widgets[id]).toBeTruthy();
            expect(ar.widgets[id]).toBeTruthy();
        }
    });
});
