import { sql } from "drizzle-orm"
import {
  bigint,
  check,
  customType,
  foreignKey,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import {
  ATTACHMENT_STATUSES,
  ATTACHMENT_TARGET_TYPES,
} from "@avuny/contracts/attachment"
import { pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"

/** Postgres bytea as a Node Buffer. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
})

/**
 * ATTACHMENTS: one row per uploaded file (attachments SPEC section 3). Bytes live in
 * `attachment_chunks` behind the AttachmentStore interface, so a later move to object storage
 * changes the store only. Integrity: org first everywhere; target type is one of a fixed list;
 * size is positive; status is active or deleted (soft delete, 30 day recovery before the bytes go).
 * Not expressible here: that the target exists and the user may read it (the service checks).
 */
export const attachments = pgTable(
  "attachments",
  {
    id: pk(),
    orgId: orgRef(),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    sha256: text("sha256").notNull(),
    status: text("status").notNull().default("active"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, {
      onDelete: "set null",
    }),
    uploadedAt: timestamptz("uploaded_at").notNull().defaultNow(),
    deletedBy: uuid("deleted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    deletedAt: timestamptz("deleted_at"),
    ...timestamps(),
  },
  (t) => [
    unique("ux_attachment_org_id").on(t.orgId, t.id),
    index("ix_attachment_target").on(t.orgId, t.targetType, t.targetId),
    index("ix_attachment_status").on(t.orgId, t.status),
    check(
      "ck_attachment_target_type",
      sql`${t.targetType} in (${sql.raw(ATTACHMENT_TARGET_TYPES.map((v) => `'${v}'`).join(", "))})`
    ),
    check(
      "ck_attachment_status",
      sql`${t.status} in (${sql.raw(ATTACHMENT_STATUSES.map((v) => `'${v}'`).join(", "))})`
    ),
    check("ck_attachment_size", sql`${t.sizeBytes} > 0`),
  ]
)

/**
 * ATTACHMENT_CHUNKS: the bytes of a file in pieces of at most 256 KB, so no single row or request
 * is large. Written and read only through the database AttachmentStore.
 */
export const attachmentChunks = pgTable(
  "attachment_chunks",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    attachmentId: uuid("attachment_id").notNull(),
    chunkNo: integer("chunk_no").notNull(),
    bytes: bytea("bytes").notNull(),
    byteLength: integer("byte_length").notNull(),
  },
  (t) => [
    foreignKey({
      name: "fk_attachment_chunk_attachment",
      columns: [t.orgId, t.attachmentId],
      foreignColumns: [attachments.orgId, attachments.id],
    }).onDelete("cascade"),
    uniqueIndex("ux_attachment_chunk").on(t.attachmentId, t.chunkNo),
    index("ix_attachment_chunk_org").on(t.orgId, t.attachmentId),
    check(
      "ck_attachment_chunk",
      sql`${t.chunkNo} >= 0 and ${t.byteLength} between 1 and 262144`
    ),
  ]
)

export type Attachment = typeof attachments.$inferSelect
export type NewAttachment = typeof attachments.$inferInsert
export type AttachmentChunk = typeof attachmentChunks.$inferSelect
