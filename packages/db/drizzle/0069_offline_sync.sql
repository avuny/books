CREATE TABLE "sync_applied_mutations" (
	"idempotency_key" text NOT NULL,
	"org_id" uuid NOT NULL,
	"payload_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sync_applied_mutations_org_id_idempotency_key_pk" PRIMARY KEY("org_id","idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "sync_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"key" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"status" text DEFAULT 'PRESIGNED' NOT NULL,
	"parent_entity" text,
	"parent_entity_id" uuid,
	"confirmed_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_attachments_status" CHECK ("sync_attachments"."status" IN ('PRESIGNED', 'CONFIRMED', 'EXPIRED', 'FAILED'))
);
--> statement-breakpoint
CREATE TABLE "sync_audit_chain" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"seq" bigint NOT NULL,
	"prev_hash" text,
	"entry_hash" text NOT NULL,
	"event" text NOT NULL,
	"resource_id" uuid,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"status" text DEFAULT 'CAPTURED' NOT NULL,
	"payload" jsonb NOT NULL,
	"expires_at" timestamp with time zone,
	"posted_document_id" uuid,
	"promotion_error_code" text,
	"promotion_started_at" timestamp with time zone,
	"promotion_lease_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_captures_entity" CHECK ("sync_captures"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement')),
	CONSTRAINT "ck_sync_captures_status" CHECK ("sync_captures"."status" IN ('CAPTURED', 'PROMOTING', 'PROMOTED', 'FAILED', 'EXPIRED', 'VOIDED'))
);
--> statement-breakpoint
CREATE TABLE "sync_change_log" (
	"change_id" bigserial PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"client_entity_id" uuid,
	"server_entity_id" uuid,
	"op" text NOT NULL,
	"payload" jsonb NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"actor_id" uuid,
	"device_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_change_log_entity" CHECK ("sync_change_log"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement')),
	CONSTRAINT "ck_sync_change_log_op" CHECK ("sync_change_log"."op" IN ('upsert', 'delete'))
);
--> statement-breakpoint
CREATE TABLE "sync_reconciliation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"findings" jsonb NOT NULL,
	"counts" jsonb NOT NULL,
	CONSTRAINT "ck_sync_reconciliation_runs_status" CHECK ("sync_reconciliation_runs"."status" IN ('running', 'succeeded', 'failed', 'drift'))
);
--> statement-breakpoint
CREATE TABLE "sync_state" (
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"last_checkpoint" text,
	"last_sync_at" timestamp with time zone,
	"schema_version" bigint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_tombstones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"change_id" bigint NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_tombstones_entity" CHECK ("sync_tombstones"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement'))
);
--> statement-breakpoint
ALTER TABLE "sync_applied_mutations" ADD CONSTRAINT "sync_applied_mutations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_attachments" ADD CONSTRAINT "sync_attachments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_audit_chain" ADD CONSTRAINT "sync_audit_chain_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_captures" ADD CONSTRAINT "sync_captures_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_change_log" ADD CONSTRAINT "sync_change_log_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_reconciliation_runs" ADD CONSTRAINT "sync_reconciliation_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_state" ADD CONSTRAINT "sync_state_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_tombstones" ADD CONSTRAINT "sync_tombstones_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_sync_attachments_org_key" ON "sync_attachments" USING btree ("org_id","key");--> statement-breakpoint
CREATE INDEX "ix_sync_attachments_org_parent" ON "sync_attachments" USING btree ("org_id","parent_entity","parent_entity_id");--> statement-breakpoint
CREATE INDEX "ix_sync_attachments_org_status" ON "sync_attachments" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_sync_audit_chain_org_seq" ON "sync_audit_chain" USING btree ("org_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_audit_chain_org_seq" ON "sync_audit_chain" USING btree ("org_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_captures_org_entity_row" ON "sync_captures" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
CREATE INDEX "ix_sync_captures_org_status" ON "sync_captures" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_sync_captures_posted_document" ON "sync_captures" USING btree ("posted_document_id");--> statement-breakpoint
CREATE INDEX "ix_sync_captures_promoting" ON "sync_captures" USING btree ("org_id","status","promotion_lease_expires_at");--> statement-breakpoint
CREATE INDEX "ix_sync_change_log_org_change" ON "sync_change_log" USING btree ("org_id","change_id");--> statement-breakpoint
CREATE INDEX "ix_sync_change_log_org_entity" ON "sync_change_log" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
CREATE INDEX "ix_sync_reconciliation_runs_org_started" ON "sync_reconciliation_runs" USING btree ("org_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_state_org_user_device" ON "sync_state" USING btree ("org_id","user_id","device_id");--> statement-breakpoint
CREATE INDEX "ix_sync_tombstones_org_change" ON "sync_tombstones" USING btree ("org_id","change_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_tombstones_org_entity_row" ON "sync_tombstones" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
INSERT INTO "scheduled_jobs" ("key", "schedule", "params") VALUES ('sync_reconciliation', '0 3 * * *', '{"orgScope":"all"}'::jsonb) ON CONFLICT ("key") DO NOTHING;
