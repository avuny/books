const READ = "2026-11-30";
const f = (name, target, extra = {}) => ({ name, target, headerSeen: "vendor-table", ...extra });
/**
 * Zoho Books (US help). The field names come from Zoho's own "Migrate from QuickBooks Online"
 * page, which lists Zoho import fields next to the QuickBooks report columns. That page says which
 * Zoho fields are mandatory. It is a US page; other regions and editions can differ. Zoho does
 * not publish its sample files outside the product, so fixtures stay synthetic.
 */
export const ZOHO_BOOKS_PROFILE = {
    system: "zoho",
    edition: "Books (US help pages)",
    version: "help pages read 2026-11-30",
    verifiedOn: READ,
    fixtureOrigin: "synthetic-from-documentation",
    sources: [
        { title: "Import data into Zoho Books", url: "https://www.zoho.com/us/books/help/import-export/import.html", readOn: READ },
        { title: "Migrate from QuickBooks Online to Zoho Books (field mapping tables)", url: "https://www.zoho.com/us/books/help/migration/quickbooks-online.html", readOn: READ },
        { title: "Export data from Zoho Books", url: "https://www.zoho.com/us/books/help/import-export/export.html", readOn: READ },
        { title: "Back up your data", url: "https://www.zoho.com/us/books/help/import-export/backup-your-data.html", readOn: READ },
    ],
    entities: {
        accounting: {
            supportLevel: "PARTIAL",
            fields: [
                f("Account Code", "code"),
                f("Account Name", "name", { required: true }),
                f("Account Type", "type", { required: true, note: "Zoho's type names are not listed on the page read; needs a user value map" }),
                f("Parent Account", "parentId"),
                f("Description", "description"),
                f("Currency", null, { required: true }),
            ],
            limits: ["Files: CSV, TSV or XLS; the user picks encoding and delimiter", "Fields follow the given order and every column must exist, even if empty"],
            notes: ["Our account type maps to Zoho's type by the user's value map."],
        },
        customer: {
            supportLevel: "PARTIAL",
            fields: [
                f("Display Name", "displayName", { required: true }),
                f("Company Name", "legalName"),
                f("Email ID", "email"),
                f("Mobile Phone", "mobile"),
                f("Website", null),
                f("Payment Terms", "paymentTermId"),
                f("Billing Street2", "street"),
                f("Billing City", "city"),
                f("Billing State", "state"),
                f("Billing Code", "postalCode"),
                f("Billing Country", "country"),
                f("Tax Rate", null, { required: true, note: "Mandatory for customers on the migration page" }),
                f("Taxable", null, { required: true }),
                f("Currency Code", null, { required: true }),
            ],
            limits: ["Mandatory fields in Zoho: Display Name, Tax Rate, Taxable, Currency Code (customers)"],
            notes: ["Resale number, credit card and customer type have no Zoho field; they become custom fields."],
        },
        vendor: {
            supportLevel: "PARTIAL",
            fields: [
                f("Vendor Display Name", "displayName", { required: true }),
                f("Company Name", "legalName"),
                f("Email ID", "email"),
                f("Billing Street2", "street"),
                f("Billing City", "city"),
                f("Billing Country", "country"),
                f("Payment Terms", "paymentTermId"),
                f("Currency Code", null, { required: true }),
            ],
            limits: ["Mandatory fields in Zoho: Vendor Display Name, Currency Code"],
            notes: ["Tax ID has no Zoho vendor field on the page read."],
        },
        item: {
            supportLevel: "PARTIAL",
            fields: [
                f("Item Name", "name", { required: true }),
                f("Product Type", null),
                f("Description", "description"),
                f("Rate", "sellingPrice", { required: true }),
                f("Purchase Rate", null, { required: true }),
                f("Purchase Account", null, { required: true }),
                f("Purchase Description", null),
                f("Initial Stock", "openingQuantity", { note: "Opening stock; Zoho page says to use closing stock here" }),
                f("Initial Stock Rate", "openingCost", { note: "Opening cost per unit" }),
            ],
            limits: ["Mandatory fields in Zoho: Item Name, Rate, Purchase Rate, Purchase Account"],
            notes: ["Per-location stock, batches and our costing method have no Zoho import field."],
        },
    },
};
const w = (code, field, message) => ({ code, field, message });
/** Mandatory-field and loss check for one row against the Zoho entity. Never changes the row. */
export function checkZohoRow(entity, row) {
    const out = [];
    const has = (k) => typeof row[k] === "string" ? row[k].trim() !== "" : row[k] != null;
    const needs = (key, zoho) => {
        if (!has(key))
            out.push(w("COMPAT_VALUE_APPROXIMATED", key, `Zoho needs ${zoho}; fill it before importing`));
    };
    if (entity === "customer") {
        needs("displayName", "Display Name");
        needs("currency", "Currency Code");
        needs("taxRate", "Tax Rate");
    }
    if (entity === "vendor") {
        needs("displayName", "Vendor Display Name");
        needs("currency", "Currency Code");
    }
    if (entity === "item") {
        needs("name", "Item Name");
        needs("sellingPrice", "Rate");
        needs("costPrice", "Purchase Rate");
        needs("purchaseAccount", "Purchase Account");
        if (row.isBatchTracked)
            out.push(w("COMPAT_FIELD_DROPPED", "isBatchTracked", "Batch tracking has no Zoho import field"));
        if (row.inventoryValuationMethod)
            out.push(w("COMPAT_FIELD_DROPPED", "inventoryValuationMethod", "The costing method is not exchanged"));
    }
    if (entity === "accounting") {
        needs("name", "Account Name");
        needs("type", "Account Type");
        needs("currency", "Currency");
    }
    return out;
}
/** Zoho exports only the first 25,000 rows of a module; more needs the backup. */
export const ZOHO_EXPORT_ROW_CAP = 25000;
