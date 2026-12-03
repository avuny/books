import { check, index, pgTable, text, unique, uuid } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { DATA_EXCHANGE_LIMITS } from "@avuny/contracts/data-exchange"
import { pk, timestamps } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"

/**
 * EXTERNAL_IDENTIFIERS: stable ids across systems and re-imports. Polymorphic on purpose:
 * no FK to the target table, the resolver verifies the record still exists. source_system is
 * "layout_1", "layout_2", "layout_3", "generic:<label>" or "avuny".
 */
export const externalIdentifiers = pgTable(
  "external_identifiers",
  {
    id: pk(),
    orgId: orgRef(),
    entity: text("entity").notNull(),
    sourceSystem: text("source_system").notNull(),
    externalId: text("external_id").notNull(),
    internalId: uuid("internal_id").notNull(),
    firstJobId: uuid("first_job_id"),
    lastJobId: uuid("last_job_id"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_external_identifier_external").on(t.orgId, t.entity, t.sourceSystem, t.externalId),
    unique("ux_external_identifier_internal").on(t.orgId, t.entity, t.sourceSystem, t.internalId),
    index("ix_external_identifier_internal").on(t.orgId, t.entity, t.internalId),
    check(
      "ck_external_identifier_len",
      sql`char_length(${t.externalId}) between 1 and ${sql.raw(String(DATA_EXCHANGE_LIMITS.externalIdMaxLength))}`
    ),
  ]
)

export type ExternalIdentifier = typeof externalIdentifiers.$inferSelect
