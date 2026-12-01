-- Phase 3 (offline sync hardening). Hand-built in generated style;
-- regenerate with `drizzle-kit generate` after rebasing and diff: it
-- must contain only these changes.
--
-- 1. Promotion lease on sync_captures: a promote claims the capture
--    (status PROMOTING + lease expiry) so a second concurrent promote
--    of the same capture is refused instead of racing the saga.
--    The status check is widened to include PROMOTING.
-- 2. sync_attachments: one row per presigned upload, so a presigned
--    object is no longer unreferenced — confirm links it to its parent.
-- 3. sync_audit_chain: hash-chained append-only audit entries for sync
--    events (prev_hash -> entry_hash, per-org seq). This is IN ADDITION
--    to platform_audit_events / the activity log, which it does not
--    replace: those stay the human audit trail; the chain is the
--    tamper-evidence layer the reconciliation job verifies.
-- 4. sync_reconciliation_runs: one row per reconciliation run, with
--    its drift findings as JSON.
-- 5. scheduled_jobs seed row for the daily reconciliation job
--    (key `sync_reconciliation`, 03:00). The runner itself lives in
--    apps/server (sync.reconciliation-job.ts); the row only schedules it.
ALTER TABLE "sync_captures" ADD COLUMN "promotion_started_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sync_captures" ADD COLUMN "promotion_lease_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "sync_captures" DROP CONSTRAINT "ck_sync_captures_status";
--> statement-breakpoint
ALTER TABLE "sync_captures" ADD CONSTRAINT "ck_sync_captures_status" CHECK ("sync_captures"."status" IN ('CAPTURED', 'PROMOTING', 'PROMOTED', 'FAILED', 'EXPIRED', 'VOIDED'));
--> statement-breakpoint
CREATE INDEX "ix_sync_captures_promoting" ON "sync_captures" USING btree ("org_id","status","promotion_lease_expires_at");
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
CREATE INDEX "ix_sync_attachments_org_key" ON "sync_attachments" USING btree ("org_id","key");--> statement-breakpoint
CREATE INDEX "ix_sync_attachments_org_parent" ON "sync_attachments" USING btree ("org_id","parent_entity","parent_entity_id");--> statement-breakpoint
CREATE INDEX "ix_sync_attachments_org_status" ON "sync_attachments" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_sync_audit_chain_org_seq" ON "sync_audit_chain" USING btree ("org_id","seq");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_audit_chain_org_seq" ON "sync_audit_chain" USING btree ("org_id","seq");--> statement-breakpoint
CREATE INDEX "ix_sync_reconciliation_runs_org_started" ON "sync_reconciliation_runs" USING btree ("org_id","started_at");--> statement-breakpoint
ALTER TABLE "sync_attachments" ADD CONSTRAINT "sync_attachments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_audit_chain" ADD CONSTRAINT "sync_audit_chain_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_reconciliation_runs" ADD CONSTRAINT "sync_reconciliation_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
INSERT INTO "scheduled_jobs" ("key", "schedule", "params") VALUES ('sync_reconciliation', '0 3 * * *', '{"orgScope":"all"}'::jsonb) ON CONFLICT ("key") DO NOTHING;
