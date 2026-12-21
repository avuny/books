/**
 * Migration compatibility (#1762, CHECK/UNIQUE enforcement #1909).
 *
 * `deploy.yml` runs `db:migrate` before it deploys either Worker. A deploy that fails after that
 * step leaves production on the previous release's code against the new schema until someone fixes
 * it — about fourteen minutes on 16 Dec. No ordering closes that window: deploying code first just
 * swaps the failure for new code against the old schema, which is worse, because the new code is the
 * half that expects the new column.
 *
 * The window is only dangerous when a migration is backward incompatible, meaning the previous
 * release's code can no longer write. That is a property of the SQL, not of the new code, so it is
 * read here from the SQL rather than inferred from a pull request's diff.
 *
 * `0121` is the case that motivated this. It adds the column nullable, backfills it, then runs
 * `SET NOT NULL` — safe for the rows, unsafe for the deploy, because the previous release inserts
 * without naming the column and the constraint rejects it.
 *
 * `CHECK` and `UNIQUE` are the fifth and sixth shapes (#1909, Khaled's ruling of 20 Dec). A
 * constraint added to a column that already existed can reject what the previous release writes into
 * it, exactly as `SET NOT NULL` can, and the same marker is the escape.
 *
 * A migration that is genuinely incompatible can still ship: it says so with
 * `-- migration-compat: <reason>` and a reviewer reads the reason in the diff.
 */

export type IncompatibilityKind =
  | "set_not_null_without_default"
  | "add_not_null_column_without_default"
  | "drop_column"
  | "rename"
  | "check_on_existing_column"
  | "unique_on_existing_column"

export interface Incompatibility {
  kind: IncompatibilityKind
  statement: string
  why: string
}

export const MARKER = /--\s*migration-compat:\s*(\S.*)$/m

/** The reason after the marker, or null when there is no marker at all. */
export function compatMarker(sql: string): string | null {
  const match = MARKER.exec(sql)
  const reason = match?.[1]?.trim()
  return reason ? reason : null
}

const statements = (sql: string) =>
  sql
    .split("--> statement-breakpoint")
    .flatMap((chunk) =>
      chunk
        .split(/;\s*\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .filter((s) => !s.split("\n").every((line) => line.trim().startsWith("--") || line.trim() === ""))

/**
 * Whether a column has a default somewhere in this migration. A `NOT NULL` column with a default is
 * safe: the previous release's insert names nothing and the default fills it. That is the whole rule
 * — it forces the additive-then-required shape across two releases.
 */
function hasDefault(sql: string, column: string): boolean {
  const quoted = column.replace(/"/g, "")
  return new RegExp(`"${quoted}"\\s+[^;]*DEFAULT`, "i").test(sql) ||
    new RegExp(`ALTER COLUMN\\s+"?${quoted}"?\\s+SET DEFAULT`, "i").test(sql)
}

/**
 * The columns this migration creates, as `table.column` keys: `ADD COLUMN` on an existing table, and
 * every column of a `CREATE TABLE` in the same file. A constraint that touches only these cannot
 * break the previous release, because that release has no such column to write (#1909 criterion 2).
 */
export function columnsCreatedHere(sql: string): Set<string> {
  const created = new Set<string>()
  for (const match of sql.matchAll(/ALTER TABLE\s+"?(\w+)"?\s+ADD COLUMN\s+"?(\w+)"?/gi)) {
    created.add(`${match[1]}.${match[2]}`)
  }
  for (const match of sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?"?(\w+)"?\s*\(([\s\S]*?)\n\);/gi)) {
    const [, table, body] = match
    for (const line of body!.split("\n")) {
      const column = /^\s*"?([A-Za-z_]\w*)"?\s+\S/.exec(line)
      if (!column) continue
      if (/^(CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|CHECK|KEY)$/i.test(column[1]!)) continue
      created.add(`${table}.${column[1]}`)
    }
  }
  return created
}

/** The columns a `CHECK` or `UNIQUE` body constrains, quoted references and bare leading names. */
function constrainedColumns(table: string, body: string): string[] {
  const columns = new Set<string>()
  for (const match of body.matchAll(/"(\w+)"\s*\.\s*"(\w+)"/g)) columns.add(match[2]!)
  for (const match of body.matchAll(/"(\w+)"/g)) {
    // A bare quoted name in the body (UNIQUE ("org_id","id")) is a column of this table.
    const name = match[1]!
    if (name !== table) columns.add(name)
  }
  for (const piece of body.split(",")) {
    const bare = /^\s*(?:[A-Za-z_]\w*\s*\.\s*)?([A-Za-z_]\w*)\s*(?:[<>=!~]|\s+in\b|\s+is\b|\s+between\b|$)/i.exec(piece)
    if (bare && !/^(not|and|or|null|true|false)$/i.test(bare[1]!)) columns.add(bare[1]!)
  }
  return [...columns]
}

export interface CompatOptions {
  /**
   * `table.column` keys created by journal entries earlier than this one — that is, the columns the
   * previous release's schema contains, and therefore the columns it can write (#1909).
   *
   * Omitted, the CHECK/UNIQUE shapes stay silent, which is how the pure per-shape probes read the
   * function; the journal sweep always passes it.
   */
  earlierColumns?: ReadonlySet<string>
}

export function incompatibleStatements(sql: string, options: CompatOptions = {}): Incompatibility[] {
  const found: Incompatibility[] = []
  const createdHere = columnsCreatedHere(sql)
  for (const statement of statements(sql)) {
    const flat = statement.replace(/\s+/g, " ")

    const setNotNull = /ALTER TABLE\s+"?(\w+)"?\s+ALTER COLUMN\s+"?(\w+)"?\s+SET NOT NULL/i.exec(flat)
    if (setNotNull) {
      const [, table, column] = setNotNull
      if (!hasDefault(sql, column!)) {
        found.push({
          kind: "set_not_null_without_default",
          statement: flat,
          why: `${table}.${column} becomes NOT NULL with no default, so the previous release's insert into ${table} is rejected`,
        })
      }
      continue
    }

    const addColumn = /ALTER TABLE\s+"?(\w+)"?\s+ADD COLUMN\s+"?(\w+)"?\s+([^;]*)/i.exec(flat)
    if (addColumn && /NOT NULL/i.test(addColumn[3]!) && !/DEFAULT/i.test(addColumn[3]!)) {
      found.push({
        kind: "add_not_null_column_without_default",
        statement: flat,
        why: `${addColumn[1]}.${addColumn[2]} is added NOT NULL with no default, so the previous release's insert into ${addColumn[1]} is rejected`,
      })
      continue
    }

    if (/ALTER TABLE\s+\S+\s+DROP COLUMN/i.test(flat)) {
      found.push({
        kind: "drop_column",
        statement: flat,
        why: "a dropped column is one the previous release still selects or writes",
      })
      continue
    }

    if (/ALTER TABLE\s+\S+\s+RENAME\s+(COLUMN\s+\S+\s+TO|TO)\s+/i.test(flat)) {
      found.push({
        kind: "rename",
        statement: flat,
        why: "a renamed column or table is one the previous release still addresses by its old name",
      })
      continue
    }

    const constraint = /ALTER TABLE\s+"?(\w+)"?\s+ADD\s+(?:CONSTRAINT\s+"?(\w+)"?\s+)?(CHECK|UNIQUE)\s*\(([\s\S]*)\)/i.exec(flat)
    if (constraint) {
      const [, table, name, shape, body] = constraint
      const columns = constrainedColumns(table!, body!)
      const existing = columns.filter(
        (column) =>
          !createdHere.has(`${table}.${column}`) &&
          (options.earlierColumns?.has(`${table}.${column}`) ?? false),
      )
      if (existing.length > 0) {
        const named = existing.map((column) => `${table}.${column}`).join(", ")
        found.push({
          kind: shape!.toUpperCase() === "CHECK" ? "check_on_existing_column" : "unique_on_existing_column",
          statement: flat,
          why: `${shape!.toUpperCase()}${name ? ` ${name}` : ""} constrains ${named}, which the previous release already writes, so a value it inserts can be rejected`,
        })
      }
    }
  }
  return found
}

/**
 * Migrations that predate the rule, with the reason each is allowed to stay as it is. Frozen: a new
 * migration may not join this list, and adding an entry is a reviewed change rather than a quiet
 * edit. Every entry here was written before the rule existed and is already applied somewhere.
 */
export const GRANDFATHERED: Record<string, string> = {
  "0006_futuristic_scourge": "pre-rule; adds and tightens organization_invitations.identifier and role_id, and drops a column, in the first schema build",
  "0015_breezy_the_twelve": "pre-rule; drops a column while the schema was still settling",
  "0043_plan_versions": "pre-rule; introduces plan_version_id across three tables and drops the column it replaces",
  "0071_pos_sale_request_hash": "pre-rule; adds pos_sales.request_hash NOT NULL with no default, so the previous release's insert of a sale is rejected — found by the lint itself, not by the grep that drew up this list",
  "0085_item_unit_mode": "pre-rule; adds items.unit_mode nullable, backfills, then SET NOT NULL — the shape this rule now forces across two releases",
  "0101_purchase_receipt_run_request": "pre-rule; adds purchase_receipt_runs.request NOT NULL with no default, the same inline shape as 0071",
  "0120_pos_sale_tax_status": "pre-rule; same shape on pos_sales.tax_status, before #1762",
  "0121_order_invoice_line_document_tax_status": "pre-rule; same shape on the sales order and invoice line tables, before #1762",
  "0001_spooky_argent": "pre-rule; CHECKs on otps.identifier and user_identifiers.value, columns the previous release wrote",
  "0013_odd_ozymandias": "pre-rule; CHECK on items expiry/tracking flags, columns the previous release wrote",
  "0023_purchase_order_tax_discount_rates": "pre-rule; CHECK on purchase_orders amount columns the previous release wrote",
  "0028_vendor_bill_payment": "pre-rule; UNIQUE (org_id, id) on purchase_receipt_lines, whose org_id the previous release wrote",
  "0037_inventory_costing_foundation": "pre-rule; CHECK on inventory_cost_allocations against movement-line columns that already existed",
  "0057_supplier_credit_note": "pre-rule; UNIQUE (org_id, id) on vendor_bill_lines, whose org_id the previous release wrote",
  "0060_payment_provider_secret_ref_check": "pre-rule; CHECK on payment_providers.secret_ref, a column the previous release wrote",
  "0061_crm_activities": "pre-rule; UNIQUE (org_id, id) on crm_opportunities, whose org_id the previous release wrote",
  "0083_tax_sales_adoption": "pre-rule; CHECK over total_amount on sales_orders and sales_invoices, both written by the previous release",
  "0086_tax_purchasing_adoption": "pre-rule; CHECK over total_amount on purchase_orders and vendor_bills, both written by the previous release",
  "0094_org_business_applications": "pre-rule; UNIQUE (application_id, id) on business_application_versions, whose application_id already existed",
  "0095_hr_expenses": "pre-rule; CHECK on attachments.target_type, a column the previous release wrote",
  "0104_payment_account_boundary": "pre-rule; CHECK on payment_accounts.kind, a column the previous release wrote",
  "0106_withholding_credit_reversal": "pre-rule; CHECKs over the amount columns of supplier_credit_notes and sales_credit_notes, all already written",
  "0108_hr_recruitment": "pre-rule; CHECK widened on attachments.target_type, a column the previous release wrote",
  "0109_pos_pin_credentials": "pre-rule; CHECK on organization_users.type, a column the previous release wrote",
  "0113_hr_training": "pre-rule; CHECK widened on attachments.target_type, a column the previous release wrote",
  "0114_checklist_template_name_limit": "pre-rule; CHECKs on hr_checklist_templates name columns that already existed",
  "0122_org_assignment_creation_source": "pre-rule; CHECK on organization_business_applications.source, a column the previous release wrote",
}
