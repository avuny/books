/**
 * Migration compatibility (#1762).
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
 * A migration that is genuinely incompatible can still ship: it says so with
 * `-- migration-compat: <reason>` and a reviewer reads the reason in the diff.
 */

export type IncompatibilityKind =
  | "set_not_null_without_default"
  | "add_not_null_column_without_default"
  | "drop_column"
  | "rename"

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

export function incompatibleStatements(sql: string): Incompatibility[] {
  const found: Incompatibility[] = []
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
}
