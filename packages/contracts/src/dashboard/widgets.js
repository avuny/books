const all = (...keys) => ({
    mode: "all",
    keys,
});
/**
 * `all` plus optional keys. A caller without an optional key still gets the widget, and the handler
 * sees in `granted` which optional keys the caller holds, so it can show the allowed part with its
 * own label (SPEC 4, composite rule: W5 gross when credit notes are not readable).
 */
const allWith = (keys, extra) => ({ mode: "all", keys, extra });
const anyWith = (keys, extra) => ({ mode: "any", keys, extra });
const any = (...keys) => ({
    mode: "any",
    keys,
});
/**
 * Single source for the server filter, the OpenAPI enum and the web renderer (SPEC 5.2).
 * Array order is the display order. A test checks every key exists in the permission catalog and
 * that every widget id has exactly one entry.
 */
export const DASHBOARD_WIDGETS = [
    {
        id: "attention",
        // read:stock-movement alone never shows the widget; it only lets the below reorder row (which
        // composes item and stock) appear for a caller who also holds read:item.
        access: anyWith([
            "read:sales-invoice",
            "read:vendor-bill",
            "read:purchase-order",
            "read:purchase-receipt",
            "read:sales-delivery",
            "read:item",
            "read:accounting",
        ], ["read:stock-movement"]),
        product: "core",
        size: "third",
    },
    {
        id: "income",
        access: all("read:accounting"),
        product: "accounting",
        size: "kpi",
    },
    {
        id: "expenses",
        access: all("read:accounting"),
        product: "accounting",
        size: "kpi",
    },
    {
        id: "net_profit",
        access: all("read:accounting"),
        product: "accounting",
        size: "kpi",
    },
    {
        id: "cash_on_hand",
        access: all("read:accounting"),
        product: "accounting",
        size: "kpi",
    },
    {
        id: "sales",
        access: allWith(["read:sales-invoice"], ["read:sales-credit-note"]),
        product: "sales",
        size: "kpi",
    },
    {
        id: "purchases",
        access: all("read:vendor-bill"),
        product: "purchasing",
        size: "kpi",
    },
    {
        id: "main_chart",
        access: any("read:accounting", "read:sales-invoice", "read:vendor-bill"),
        product: "core",
        size: "wide",
    },
    {
        id: "receivables",
        access: all("read:sales-invoice"),
        product: "sales",
        size: "third",
    },
    {
        id: "payables",
        access: all("read:vendor-bill"),
        product: "purchasing",
        size: "third",
    },
    {
        id: "cash_breakdown",
        access: all("read:accounting"),
        product: "accounting",
        size: "half",
    },
    {
        id: "stock_snapshot",
        access: all("read:item", "read:stock-movement"),
        product: "inventory",
        size: "third",
    },
    {
        id: "stock_value",
        access: all("read:accounting"),
        product: "accounting",
        size: "kpi",
    },
    {
        id: "recent_activity",
        access: any("read:sales-invoice", "read:vendor-bill", "read:customer-payment", "read:vendor-payment", "read:purchase-receipt", "read:sales-delivery"),
        product: "core",
        size: "third",
    },
];
export const getDashboardWidget = (id) => DASHBOARD_WIDGETS.find((w) => w.id === id);
