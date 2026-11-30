const READ = "2026-11-30";
/**
 * QuickBooks Online, global help pages. Everything here comes from the pages in `sources`. The US
 * and global editions word some things differently (for example account types), so type names
 * outside the three seen in the official example table are NOT mapped here: they need a user map.
 */
export const QUICKBOOKS_ONLINE_PROFILE = {
    system: "quickbooks",
    edition: "online (global help pages; US pages for products)",
    version: "help pages updated 2026",
    verifiedOn: READ,
    fixtureOrigin: "synthetic-from-documentation",
    sources: [
        {
            title: "Import your chart of accounts to QuickBooks Online",
            url: "https://quickbooks.intuit.com/learn-support/en-global/help-article/import-export-files/import-chart-accounts-quickbooks-online/L9Res1eb1_ROW_en",
            readOn: READ,
        },
        {
            title: "Which contact fields are imported from Excel?",
            url: "https://quickbooks.intuit.com/learn-support/en-global/help-article/list-management/contact-fields-imported-excel/L0fwkOCms_ROW_en",
            readOn: READ,
        },
        {
            title: "Import products and services into QuickBooks Online",
            url: "https://quickbooks.intuit.com/learn-support/en-us/help-article/list-management/import-products-services-quickbooks-online/L4o3mXx2u_US_en_US",
            readOn: READ,
        },
        {
            title: "Import data into QuickBooks Online (order of import)",
            url: "https://quickbooks.intuit.com/learn-support/en-global/help-article/import-export-files/import-data-software-quickbooks-online/L6LbxyKFZ_ROW_en",
            readOn: READ,
        },
    ],
    entities: {
        accounting: {
            supportLevel: "PARTIAL",
            fields: [
                { name: "Account Number", target: "code", headerSeen: "sample", note: "Shown as Account Number in the example table and Number in the column list" },
                { name: "Account Name", target: "name", required: true, headerSeen: "sample", note: "A subaccount is written in this column (Parent:Child)" },
                { name: "Type", target: "type", required: true, headerSeen: "sample" },
                { name: "Detail Type", target: null, required: true, headerSeen: "sample", note: "No equivalent in our chart; needs a user value map" },
                { name: "Currency", target: null, headerSeen: "documentation", note: "Only with multicurrency turned on" },
            ],
            limits: ["Accounts can be imported locked", "Import lists first: chart of accounts, then customers and suppliers, then products and services"],
            notes: ["Only three type names are confirmed by the official example table: Cash and cash equivalents, Income, Cost of Sales. Other type names are not mapped without the user."],
        },
        customer: contactEntity("customer"),
        vendor: contactEntity("vendor"),
        item: {
            supportLevel: "PARTIAL",
            fields: [
                { name: "Product and category name", target: "name", required: true, maxLength: 512, headerSeen: "documentation" },
                { name: "SKU", target: "sku", maxLength: 100, headerSeen: "documentation" },
                { name: "Description", target: "description", maxLength: 4000, headerSeen: "documentation" },
                { name: "Category", target: "categoryId", headerSeen: "documentation", note: "[Name]:[Sub-category], up to four levels" },
                { name: "Quantity as-of Date", target: "openingPostedAt", headerSeen: "documentation", note: "MM/DD/YYYY" },
                { name: "Income account", target: null, headerSeen: "documentation", note: "Cannot be a subaccount" },
                { name: "Expense account", target: null, headerSeen: "documentation", note: "Cannot be a subaccount" },
            ],
            limits: ["1,000 rows per import", "An import cannot be undone", "Product variants are no longer supported (June 1, 2026)", "Old batch import: name limit 100"],
            notes: ["Per-location stock, batches and costing method have no QuickBooks field."],
            maxRowsPerFile: 1000,
        },
    },
};
function contactEntity(kind) {
    return {
        supportLevel: "PARTIAL",
        fields: [
            { name: "Full Name", target: "displayName", required: true, maxLength: 100, headerSeen: "documentation" },
            { name: "Company", target: "legalName", maxLength: 50, headerSeen: "documentation" },
            { name: "Email", target: "email", maxLength: 100, headerSeen: "documentation" },
            { name: "Phone", target: "phone", maxLength: 21, headerSeen: "documentation" },
            { name: "Mobile", target: "mobile", maxLength: 21, headerSeen: "documentation" },
            { name: "Website", target: null, maxLength: 1000, headerSeen: "documentation" },
            { name: "Street", target: "street", maxLength: 2000, headerSeen: "documentation" },
            { name: "City", target: "city", maxLength: 255, headerSeen: "documentation" },
            { name: "Postal Code", target: "postalCode", maxLength: 30, headerSeen: "documentation" },
            { name: "Country", target: "country", maxLength: 255, headerSeen: "documentation", note: "Blank means the company's home country" },
            { name: "Opening Balance", target: null, headerSeen: "documentation" },
            { name: "Opening Balance Date", target: null, headerSeen: "documentation" },
            { name: kind === "customer" ? "Sales Tax Registration" : "Tax ID", target: "taxNumber", headerSeen: "documentation", maxLength: kind === "vendor" ? 20 : 16 },
        ],
        limits: [
            "Names are unique across employee, customer and supplier lists",
            "A name cannot contain a tab, newline, colon or quotation mark",
            "An existing contact cannot be re-imported",
            "Currency is not imported",
        ],
        notes: ["One of our parties with two roles becomes two rows, one per list."],
    };
}
/* ---------- loss and limit checks (COMPAT_* codes, R32) ---------- */
const w = (code, field, message) => ({ code, field, message });
/** Checks one contact against the documented QuickBooks Online limits. Never changes the row. */
export function checkQuickBooksContact(row, role) {
    const out = [];
    const s = (k) => (typeof row[k] === "string" ? row[k] : "");
    const name = s("displayName");
    if (name.length > 100)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "displayName", "QuickBooks names are limited to 100 characters"));
    if (/[\t\n\r:"]/.test(name))
        out.push(w("COMPAT_VALUE_APPROXIMATED", "displayName", "QuickBooks names cannot contain a tab, newline, colon or quotation mark"));
    if (s("legalName").length > 50)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "legalName", "QuickBooks company is limited to 50 characters"));
    const email = s("email");
    if (email && (!/^\S+@\S+\.\S+$/.test(email) || email.length > 100))
        out.push(w("COMPAT_VALUE_APPROXIMATED", "email", "QuickBooks needs an address with @ and a dot, up to 100 characters"));
    for (const k of ["phone", "mobile"])
        if (s(k).length > 21)
            out.push(w("COMPAT_VALUE_APPROXIMATED", k, "QuickBooks phone numbers are limited to 21 characters"));
    const tax = s("taxNumber");
    const taxMax = role === "vendor" ? 20 : 16;
    if (tax.length > taxMax)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "taxNumber", `QuickBooks tax id is limited to ${taxMax} characters`));
    if (row.currency)
        out.push(w("COMPAT_FIELD_DROPPED", "currency", "QuickBooks does not import currency from a contact list"));
    return out;
}
/** Product and category path checks. `path` is the category chain from the root. */
export function checkQuickBooksProduct(row, path = []) {
    const out = [];
    const s = (k) => (typeof row[k] === "string" ? row[k] : "");
    if (s("name").length > 512)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "name", "QuickBooks names are limited to 512 characters (100 in the old import)"));
    if (s("sku").length > 100)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "sku", "QuickBooks SKU is limited to 100 characters"));
    if (s("description").length > 4000)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "description", "QuickBooks descriptions are limited to 4,000 characters"));
    if (path.length > 4)
        out.push(w("COMPAT_VALUE_APPROXIMATED", "category", "QuickBooks categories go up to four levels; deeper levels are flattened"));
    if (row.isBatchTracked)
        out.push(w("COMPAT_FIELD_DROPPED", "isBatchTracked", "QuickBooks has no batch or expiry tracking"));
    if (row.costingMethod || row.inventoryValuationMethod)
        out.push(w("COMPAT_FIELD_DROPPED", "inventoryValuationMethod", "The costing method is not exchanged"));
    return out;
}
/** A category chain as QuickBooks writes it: `Clothing:Jackets`, up to four levels. */
export const quickBooksCategoryPath = (path) => path.slice(0, 4).join(":");
/** Splits rows into files of at most `max` rows (1,000 for QuickBooks product and list imports). */
export function splitForImport(rows, max) {
    const out = [];
    for (let i = 0; i < rows.length; i += max)
        out.push(rows.slice(i, i + max));
    return out;
}
/** The only type names the official example table confirms. Others need the user's value map. */
export const QUICKBOOKS_CONFIRMED_TYPES = {
    "Cash and cash equivalents": "ASSET",
    Income: "REVENUE",
    "Cost of Sales": "EXPENSE",
};
