/**
 * Hand-shaped rows for the populated upgrade rehearsal (#1505, follow-up to #1497).
 *
 * `--seed-touched` puts one row into every table a pending migration mentions,
 * building each value from the column's type. That is enough for a table whose
 * columns only have types, and it is not enough for a table that carries a
 * format, an amount ceiling or a two-column identity: `'x'` is not an org code,
 * `1` is not a currency, and `total_amount = subtotal_amount + tax_amount` is a
 * relation between columns that a per-column literal cannot express. Ten tables
 * were skipped for that reason, and they were the ten money documents - exactly
 * the tables a migration is most likely to touch on a real database.
 *
 * This module holds the rows that were missing, in dependency order, with fixed
 * ids so the same rows appear on every run and a divergence can name one.
 *
 * How the audit uses it:
 *
 * - Only tables present at the baseline are touched, so a minimal fixture tree
 *   in the tests is unaffected.
 * - A row is narrowed to the columns the baseline table actually has. A table
 *   in a test tree that declares three of these columns gets those three.
 * - If a baseline table has a NOT NULL column with no default that the fixture
 *   does not fill, the run fails: the fixture is incomplete for that baseline,
 *   and a half-filled row would rehearse less than it claims.
 * - FK triggers are still relaxed while seeding, as they are for the type-derived
 *   pass. The rows below bring their own parents, so the org-scoped chain is
 *   internally consistent, but a reference these fixtures miss is not caught.
 *
 * Values are deliberately varied where it changes what a backfill sees: a DRAFT
 * document and a POSTED one, a payment reversed with its reason recorded, a bill
 * with nothing received and one fully received. One well-formed row can pass a
 * backfill that assumes no nulls, a NOT NULL added with no default, and an UPDATE
 * whose join misses rows; several rows in the states a real table holds cannot.
 */

const org = "'11111111-1111-4111-8111-111111111111'"
const user1 = "'22222222-2222-4222-8222-222222222222'"
const user2 = "'22222222-2222-4222-8222-222222222223'"
const customer = "'33333333-3333-4333-8333-333333333333'"
const supplier = "'44444444-4444-4444-8444-444444444444'"
const unit = "'55555555-5555-4555-8555-555555555555'"
const category = "'66666666-6666-4666-8666-666666666666'"
const unitCollection = "'77777777-7777-4777-8777-777777777777'"
const item = "'88888888-8888-4888-8888-888888888888'"
const warehouse = "'99999999-9999-4999-8999-999999999999'"
const location = "'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'"
const paymentTerm = "'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'"
const journalDraft = "'cccccccc-cccc-4ccc-8ccc-cccccccccccc'"
const journalPosted = "'cccccccc-cccc-4ccc-8ccc-cccccccccccd'"
const purchaseOrder1 = "'dddddddd-dddd-4ddd-8ddd-dddddddddddd'"
const purchaseOrder2 = "'dddddddd-dddd-4ddd-8ddd-ddddddddddde'"
const purchaseOrderLine1 = "'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'"
const purchaseOrderLine2 = "'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeef'"
const receipt = "'f0000000-0000-4000-8000-000000000001'"
const receiptLine1 = "'f0000000-0000-4000-8000-000000000002'"
const receiptLine2 = "'f0000000-0000-4000-8000-000000000003'"
const salesOrder1 = "'f0000000-0000-4000-8000-000000000004'"
const salesOrder2 = "'f0000000-0000-4000-8000-000000000005'"
const invoice1 = "'f0000000-0000-4000-8000-000000000006'"
const invoice2 = "'f0000000-0000-4000-8000-000000000007'"
const creditNote1 = "'f0000000-0000-4000-8000-000000000008'"
const creditNote2 = "'f0000000-0000-4000-8000-000000000009'"
const bill1 = "'f0000000-0000-4000-8000-00000000000a'"
const bill2 = "'f0000000-0000-4000-8000-00000000000b'"
const billLine1 = "'f0000000-0000-4000-8000-00000000000c'"
const billLine2 = "'f0000000-0000-4000-8000-00000000000d'"
const customerPayment1 = "'f0000000-0000-4000-8000-00000000000e'"
const customerPayment2 = "'f0000000-0000-4000-8000-00000000000f'"
const vendorPayment1 = "'f0000000-0000-4000-8000-000000000010'"
const vendorPayment2 = "'f0000000-0000-4000-8000-000000000011'"
const posSale1 = "'f0000000-0000-4000-8000-000000000012'"
const posSale2 = "'f0000000-0000-4000-8000-000000000013'"

/**
 * Ordered: every row's parents appear before it. The order is the dependency
 * order, not alphabetical, and it is the reason this is a list and not a map.
 */
export const SEED_FIXTURES = [
  // ---- reference rows the org needs, empty at the baseline ----
  {
    table: "currencies",
    why: "organizations.default_currency points here; the baseline has no rows",
    rows: [
      { code: "'USD'", name: "'US Dollar'" },
      { code: "'EGP'", name: "'Egyptian Pound'" },
    ],
  },
  {
    table: "timezones",
    why: "organizations.timezone points here; the baseline has no rows",
    rows: [{ name: "'Africa/Cairo'" }, { name: "'UTC'" }],
  },
  {
    table: "countries",
    why: "organizations.country_code points here",
    rows: [
      { code: "'US'", name: "'United States'", currency_code: "'USD'" },
      { code: "'EG'", name: "'Egypt'", currency_code: "'EGP'" },
    ],
  },

  // ---- the org and its people ----
  {
    table: "users",
    why: "organization_users and the posted_by columns point here",
    rows: [
      { id: user1, name: "'Demo Owner'", password_hash: "'x'" },
      { id: user2, name: "'Demo Clerk'", password_hash: "'x'" },
    ],
  },
  {
    table: "organizations",
    why: "ck_org_code_format and ck_org_code_no_double_hyphen; every money document is org-scoped",
    rows: [
      {
        id: org,
        code: "'demo-org'",
        name: "'Demo Trading Co'",
        country_code: "'US'",
        default_currency: "'USD'",
        timezone: "'Africa/Cairo'",
      },
    ],
  },
  {
    table: "organization_users",
    why: "ck_org_user_username_format, and one owner plus one managed member exercises ux_org_one_owner",
    rows: [
      { id: "'f1000000-0000-4000-8000-000000000001'", org_id: org, user_id: user1, type: "'owner'", username: "'demo.owner'" },
      { id: "'f1000000-0000-4000-8000-000000000002'", org_id: org, user_id: user2, type: "'managed'", username: "'demo.clerk'" },
    ],
  },

  // ---- inventory master data the supply-chain rows hang off ----
  {
    table: "units",
    why: "items, purchase_order_lines and vendor_bill_lines reference a unit",
    rows: [{ id: unit, org_id: org, name: "'Piece'", symbol: "'pc'", type: "'count'" }],
  },
  {
    table: "item_categories",
    why: "items.category_id",
    rows: [{ id: category, org_id: org, name: "'General'" }],
  },
  {
    table: "unit_collections",
    why: "items references (org_id, unit_collection_id, base_unit_id) together",
    rows: [{ id: unitCollection, org_id: org, base_unit_id: unit, name: "'Each'" }],
  },
  {
    table: "items",
    why: "the item every purchase and vendor bill line refers to",
    rows: [
      {
        id: item,
        org_id: org,
        name: "'Widget A'",
        base_unit_id: unit,
        unit_collection_id: unitCollection,
        // Not null with no default since 0085. The collection above holds one unit, so the item
        // is "single" rather than "collection" - the same value the 0085 backfill would give it.
        unit_mode: "'single'",
        category_id: category,
        cost_price: "100",
        selling_price: "150",
      },
    ],
  },
  {
    table: "warehouses",
    why: "sales_orders, purchase_orders and receipt lines reference a warehouse",
    rows: [{ id: warehouse, org_id: org, code: "'WH1'", name: "'Main warehouse'", type: "'physical'" }],
  },
  {
    table: "warehouse_locations",
    why: "purchase_order_lines and purchase_receipt_lines reference a location inside the warehouse",
    rows: [
      {
        id: location,
        org_id: org,
        warehouse_id: warehouse,
        code: "'A1'",
        full_code: "'WH1/A1'",
        name: "'Aisle 1'",
        type: "'bin'",
        path_ids: "ARRAY[" + location + "::uuid]",
        tree_depth: "0",
      },
    ],
  },
  {
    table: "payment_terms",
    why: "sales_orders, sales_invoices, vendor_bills and purchase_orders reference payment terms",
    rows: [{ id: paymentTerm, org_id: org, code: "'NET30'", name: "'Net 30'", method: "'NET_DAYS'", days: "30" }],
  },
  {
    table: "journal_entries",
    why: "a posted document points at its journal entry; the DRAFT/POSTED pair exercises both check arms",
    rows: [
      {
        id: journalDraft,
        org_id: org,
        entry_seq: "1",
        entry_number: "'JE-000001'",
        entry_date: "'2026-01-15'",
        currency: "'USD'",
      },
      {
        id: journalPosted,
        org_id: org,
        entry_seq: "2",
        entry_number: "'JE-000002'",
        entry_date: "'2026-02-15'",
        currency: "'USD'",
        status: "'POSTED'",
        posted_at: "now()",
        posted_by: user1,
      },
    ],
  },
  {
    table: "parties",
    why: "every money document names a customer or a supplier",
    rows: [
      { id: customer, org_id: org, party_type: "'ORGANIZATION'", display_name: "'Acme Customer'" },
      { id: supplier, org_id: org, party_type: "'ORGANIZATION'", display_name: "'Beta Supplier'" },
    ],
  },

  // ---- the supply chain a vendor bill line hangs off ----
  {
    table: "purchase_orders",
    why: "ck_purchase_order_currency_fmt and ck_purchase_order_number_fmt; receipt lines and bills descend from it",
    rows: [
      {
        id: purchaseOrder1,
        org_id: org,
        number: "'PO-000001'",
        party_id: supplier,
        order_date: "'2026-01-10'",
        expected_delivery_date: "'2026-01-20'",
        payment_term_id: paymentTerm,
        currency: "'USD'",
        warehouse_id: warehouse,
        subtotal_amount: "1700",
        discount_amount: "0",
        tax_amount: "255",
        total_amount: "1955",
      },
      {
        id: purchaseOrder2,
        org_id: org,
        number: "'PO-000002'",
        party_id: supplier,
        order_date: "'2026-02-10'",
        currency: "'EGP'",
        warehouse_id: warehouse,
        subtotal_amount: "500",
        discount_amount: "0",
        tax_amount: "0",
        total_amount: "500",
        status: "'CONFIRMED'",
        confirmed_by: user1,
        confirmed_at: "now()",
      },
    ],
  },
  {
    table: "purchase_order_lines",
    why: "purchase_receipt_lines points at a PO line",
    rows: [
      {
        id: purchaseOrderLine1,
        org_id: org,
        purchase_order_id: purchaseOrder1,
        line_no: "1",
        item_id: item,
        warehouse_id: warehouse,
        location_id: location,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        ordered_qty: "5",
        ordered_base_qty: "5",
        unit_price: "100",
        line_net_amount: "500",
        tax_rate_bps: "1500",
        tax_amount: "75",
        line_total_amount: "575",
      },
      {
        id: purchaseOrderLine2,
        org_id: org,
        purchase_order_id: purchaseOrder1,
        line_no: "2",
        item_id: item,
        warehouse_id: warehouse,
        location_id: location,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        ordered_qty: "12",
        ordered_base_qty: "12",
        unit_price: "100",
        line_net_amount: "1200",
        tax_rate_bps: "1500",
        tax_amount: "180",
        line_total_amount: "1380",
      },
    ],
  },
  {
    table: "purchase_receipts",
    why: "vendor_bill_lines.purchase_receipt_id; ck number format PR-######",
    rows: [
      {
        id: receipt,
        org_id: org,
        number: "'PR-000001'",
        purchase_order_id: purchaseOrder1,
        party_id: supplier,
        receipt_date: "'2026-01-18'",
        currency: "'USD'",
      },
    ],
  },
  {
    table: "purchase_receipt_lines",
    why: "vendor_bill_lines.purchase_receipt_line_id, and the quantity checks that must hold on a received line",
    rows: [
      {
        id: receiptLine1,
        org_id: org,
        purchase_receipt_id: receipt,
        line_no: "1",
        purchase_order_line_id: purchaseOrderLine1,
        item_id: item,
        warehouse_id: warehouse,
        location_id: location,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        received_qty: "5",
        accepted_qty: "5",
        received_base_qty: "5",
        accepted_base_qty: "5",
      },
      {
        id: receiptLine2,
        org_id: org,
        purchase_receipt_id: receipt,
        line_no: "2",
        purchase_order_line_id: purchaseOrderLine2,
        item_id: item,
        warehouse_id: warehouse,
        location_id: location,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        received_qty: "12",
        accepted_qty: "12",
        received_base_qty: "12",
        accepted_base_qty: "12",
      },
    ],
  },

  // ---- the money documents themselves: the ten tables that were skipped ----
  {
    table: "sales_orders",
    why: "ck_sales_order_currency_fmt and ck_sales_order_number_fmt",
    rows: [
      {
        id: salesOrder1,
        org_id: org,
        number: "'SO-000001'",
        party_id: customer,
        order_date: "'2026-01-05'",
        payment_term_id: paymentTerm,
        currency: "'USD'",
        warehouse_id: warehouse,
        subtotal_amount: "1000",
        discount_amount: "0",
        tax_amount: "150",
        total_amount: "1150",
      },
      {
        id: salesOrder2,
        org_id: org,
        number: "'SO-000002'",
        party_id: customer,
        order_date: "'2026-02-05'",
        requested_delivery_date: "'2026-02-15'",
        currency: "'EGP'",
        warehouse_id: warehouse,
        subtotal_amount: "2000",
        discount_amount: "100",
        tax_amount: "285",
        total_amount: "2185",
        status: "'CONFIRMED'",
        confirmed_by: user1,
        confirmed_at: "now()",
      },
    ],
  },
  {
    table: "sales_invoices",
    why: "ck_sales_invoice_number_fmt, ck_sales_invoice_total and ck_sales_invoice_due_date",
    rows: [
      {
        id: invoice1,
        org_id: org,
        number: "'INV-000001'",
        sales_order_id: salesOrder1,
        party_id: customer,
        customer_name_snapshot: "'Acme Customer'",
        invoice_date: "'2026-01-06'",
        due_date: "'2026-02-05'",
        currency: "'USD'",
        subtotal_amount: "1000",
        discount_amount: "0",
        tax_amount: "150",
        total_amount: "1150",
      },
      {
        id: invoice2,
        org_id: org,
        number: "'INV-000002'",
        sales_order_id: salesOrder2,
        party_id: customer,
        invoice_date: "'2026-02-06'",
        due_date: "'2026-03-08'",
        currency: "'EGP'",
        subtotal_amount: "2000",
        discount_amount: "0",
        tax_amount: "285",
        total_amount: "2285",
        status: "'POSTED'",
        journal_entry_id: journalPosted,
        posted_at: "now()",
        posted_by: user1,
      },
    ],
  },
  {
    table: "sales_credit_notes",
    why: "ck_sales_credit_note_amount_max and ck_sales_credit_note_total (total = net + tax, and >= 1)",
    rows: [
      {
        id: creditNote1,
        org_id: org,
        number: "'CN-000001'",
        sales_invoice_id: invoice1,
        party_id: customer,
        credit_date: "'2026-01-20'",
        reason: "'Damaged on arrival'",
        currency: "'USD'",
        net_amount: "100",
        tax_amount: "15",
        total_amount: "115",
        status: "'POSTED'",
        posted_at: "now()",
        posted_by: user1,
      },
      {
        id: creditNote2,
        org_id: org,
        number: "'CN-000002'",
        sales_invoice_id: invoice2,
        party_id: customer,
        credit_date: "'2026-02-20'",
        reason: "'Price adjustment'",
        currency: "'EGP'",
        net_amount: "250",
        tax_amount: "37",
        total_amount: "287",
      },
    ],
  },
  {
    table: "vendor_bills",
    why: "ck_vendor_bill_number_fmt, ck_vendor_bill_total and ck_vendor_bill_due_date",
    rows: [
      {
        id: bill1,
        org_id: org,
        number: "'BILL-000001'",
        party_id: supplier,
        supplier_invoice_number: "'SUP-INV-1'",
        invoice_date: "'2026-01-19'",
        due_date: "'2026-02-18'",
        payment_term_id: paymentTerm,
        currency: "'USD'",
        subtotal_amount: "500",
        tax_amount: "75",
        total_amount: "575",
        received_value: "0",
      },
      {
        id: bill2,
        org_id: org,
        number: "'BILL-000002'",
        party_id: supplier,
        supplier_invoice_number: "'SUP-INV-2'",
        invoice_date: "'2026-02-19'",
        due_date: "'2026-03-21'",
        currency: "'USD'",
        subtotal_amount: "1200",
        tax_amount: "180",
        total_amount: "1380",
        received_value: "1380",
        status: "'POSTED'",
        journal_entry_id: journalPosted,
        posted_at: "now()",
        posted_by: user1,
      },
    ],
  },
  {
    table: "vendor_bill_lines",
    why: "ck_vendor_bill_line_amount (net >= 1, total = net + tax), ck_vendor_bill_line_qty and ck_vendor_bill_line_tax_rate",
    rows: [
      {
        id: billLine1,
        org_id: org,
        vendor_bill_id: bill1,
        line_no: "1",
        purchase_receipt_id: receipt,
        purchase_receipt_line_id: receiptLine1,
        item_id: item,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        billed_qty: "5",
        billed_base_qty: "5",
        net_amount: "500",
        tax_rate_bps: "1500",
        tax_amount: "75",
        line_total_amount: "575",
        matched_value: "575",
      },
      {
        id: billLine2,
        org_id: org,
        vendor_bill_id: bill2,
        line_no: "1",
        purchase_receipt_id: receipt,
        purchase_receipt_line_id: receiptLine2,
        item_id: item,
        unit_id: unit,
        base_unit_factor_snapshot: "1",
        billed_qty: "12",
        billed_base_qty: "12",
        net_amount: "1200",
        tax_rate_bps: "1500",
        tax_amount: "180",
        line_total_amount: "1380",
        matched_value: "0",
      },
    ],
  },
  {
    table: "customer_payments",
    why: "ck_customer_payment_number_fmt and ck_customer_payment_amount_max; a DRAFT and a REVERSED one",
    rows: [
      {
        id: customerPayment1,
        org_id: org,
        number: "'CP-000001'",
        party_id: customer,
        payment_date: "'2026-01-25'",
        method: "'cash'",
        reference_number: "'RCPT-1'",
        currency: "'USD'",
        amount: "500",
      },
      {
        id: customerPayment2,
        org_id: org,
        number: "'CP-000002'",
        party_id: customer,
        payment_date: "'2026-02-25'",
        method: "'bank'",
        reference_number: "'TRX-2'",
        currency: "'USD'",
        amount: "750",
        status: "'REVERSED'",
        reversed_at: "now()",
        reversed_by: user1,
        reverse_reason: "'Customer reversed the transfer'",
      },
    ],
  },
  {
    table: "vendor_payments",
    why: "ck_vendor_payment_number_fmt and ck_vendor_payment_amount_max; a POSTED and a DRAFT one",
    rows: [
      {
        id: vendorPayment1,
        org_id: org,
        number: "'VP-000001'",
        party_id: supplier,
        payment_date: "'2026-01-28'",
        method: "'bank'",
        reference_number: "'WIRE-1'",
        currency: "'USD'",
        amount: "575",
        status: "'POSTED'",
        posted_at: "now()",
        posted_by: user1,
      },
      {
        id: vendorPayment2,
        org_id: org,
        number: "'VP-000002'",
        party_id: supplier,
        payment_date: "'2026-02-28'",
        method: "'cash'",
        currency: "'EGP'",
        amount: "200",
      },
    ],
  },
  // ---- quick sales: the enum-only migration shape (#1669, follow-up to #1613) ----
  {
    table: "pos_sales",
    why: "ck_pos_sale_key_len, ck_pos_sale_hash_len and ck_pos_sale_failed_fields; a sale mid-flight and one that failed at a step",
    rows: [
      {
        // A quick sale driven part way: the order exists, the rest has not posted. This is the
        // shape a cancel acts on, and the one the type-derived pass cannot build, because an
        // idempotency key has a length and a request hash is exactly 64 characters.
        id: posSale1,
        org_id: org,
        idempotency_key: "'pos-sale-fixture-0001'",
        request_hash: "'5f2c0d1e8a4b7c3d9e6f1a2b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f'",
        status: "'PROCESSING'",
        party_id: customer,
        tax_status: "'TAX_RESOLVED'",
        created_by: user1,
      },
      {
        // A sale that stopped at the invoice step: ck_pos_sale_failed_fields requires the step and
        // the code to travel together, so a row that carries one without the other is not a row.
        id: posSale2,
        org_id: org,
        idempotency_key: "'pos-sale-fixture-0002'",
        request_hash: "'0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9'",
        status: "'FAILED'",
        party_id: customer,
        failed_step: "'INVOICE'",
        error_code: "'POS_SALE_STEP_FAILED'",
        tax_status: "'TAX_NOT_CONFIGURED'",
        created_by: user1,
      },
    ],
  },
]

/** Tables this module seeds, so the type-derived pass can stand aside for them. */
export const FIXTURE_TABLES = new Set(SEED_FIXTURES.map((f) => f.table))
