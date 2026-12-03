import type { CompatibilityProfile, CompatWarning, ProfileField } from "./types.js"

const READ = "2026-11-30"

const f = (name: string, target: string | null, extra: Partial<ProfileField> = {}): ProfileField => ({ name, target, headerSeen: "vendor-table", ...extra })

/**
 * layout 2 (US help). The field names come from layout 2's own "Migrate from layout 1"
 * page, which lists layout 2 import fields next to the layout 1 report columns. That page says which
 * layout 2 fields are mandatory. It is a US page; other regions and editions can differ. layout 2 does
 * not publish its sample files outside the product, so fixtures stay synthetic.
 */
export const LAYOUT_2_PROFILE: CompatibilityProfile = {
  system: "layout_2",
  edition: "Books (US help pages)",
  version: "help pages read 2026-11-30",
  verifiedOn: READ,
  fixtureOrigin: "synthetic-from-documentation",
  sources: [
    { title: "Import data into layout 2", readOn: READ },
    { title: "Migrate from layout 1 to layout 2 (field mapping tables)", readOn: READ },
    { title: "Export data from layout 2", readOn: READ },
    { title: "Back up your data", readOn: READ },
  ],
  entities: {
    accounting: {
      supportLevel: "PARTIAL",
      fields: [
        f("Account Code", "code"),
        f("Account Name", "name", { required: true }),
        f("Account Type", "type", { required: true, note: "layout 2's type names are not listed on the page read; needs a user value map" }),
        f("Parent Account", "parentId"),
        f("Description", "description"),
        f("Currency", null, { required: true }),
      ],
      limits: ["Files: CSV, TSV or XLS; the user picks encoding and delimiter", "Fields follow the given order and every column must exist, even if empty"],
      notes: ["Our account type maps to layout 2's type by the user's value map."],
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
      limits: ["Mandatory fields in layout 2: Display Name, Tax Rate, Taxable, Currency Code (customers)"],
      notes: ["Resale number, credit card and customer type have no layout 2 field; they become custom fields."],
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
      limits: ["Mandatory fields in layout 2: Vendor Display Name, Currency Code"],
      notes: ["Tax ID has no layout 2 vendor field on the page read."],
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
        f("Initial Stock", "openingQuantity", { note: "Opening stock; layout 2 page says to use closing stock here" }),
        f("Initial Stock Rate", "openingCost", { note: "Opening cost per unit" }),
      ],
      limits: ["Mandatory fields in layout 2: Item Name, Rate, Purchase Rate, Purchase Account"],
      notes: ["Per-location stock, batches and our costing method have no layout 2 import field."],
    },
  },
}

const w = (code: CompatWarning["code"], field: string, message: string): CompatWarning => ({ code, field, message })

/** Mandatory-field and loss check for one row against the layout 2 entity. Never changes the row. */
export function checkLayout2Row(entity: "customer" | "vendor" | "item" | "accounting", row: Record<string, unknown>): CompatWarning[] {
  const out: CompatWarning[] = []
  const has = (k: string) => typeof row[k] === "string" ? (row[k] as string).trim() !== "" : row[k] != null
  const needs = (key: string, layout_2: string) => {
    if (!has(key)) out.push(w("COMPAT_VALUE_APPROXIMATED", key, `layout 2 needs ${layout_2}; fill it before importing`))
  }
  if (entity === "customer") {
    needs("displayName", "Display Name")
    needs("currency", "Currency Code")
    needs("taxRate", "Tax Rate")
  }
  if (entity === "vendor") {
    needs("displayName", "Vendor Display Name")
    needs("currency", "Currency Code")
  }
  if (entity === "item") {
    needs("name", "Item Name")
    needs("sellingPrice", "Rate")
    needs("costPrice", "Purchase Rate")
    needs("purchaseAccount", "Purchase Account")
    if (row.isBatchTracked) out.push(w("COMPAT_FIELD_DROPPED", "isBatchTracked", "Batch tracking has no layout 2 import field"))
    if (row.inventoryValuationMethod) out.push(w("COMPAT_FIELD_DROPPED", "inventoryValuationMethod", "The costing method is not exchanged"))
  }
  if (entity === "accounting") {
    needs("name", "Account Name")
    needs("type", "Account Type")
    needs("currency", "Currency")
  }
  return out
}

/** layout 2 exports only the first 25,000 rows of a module; more needs the backup. */
export const LAYOUT_2_EXPORT_ROW_CAP = 25000
