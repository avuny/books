CREATE TABLE "document_usage_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"quota_key" text NOT NULL,
	"document_id" uuid NOT NULL,
	"period" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"source" text DEFAULT 'user' NOT NULL,
	"over_limit" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "document_usage_ledger_key_chk" CHECK ("document_usage_ledger"."quota_key" like 'limit.%'),
	CONSTRAINT "document_usage_ledger_source_chk" CHECK ("document_usage_ledger"."source" in ('user', 'api', 'import', 'pos_sync', 'historical_migration'))
);
--> statement-breakpoint
ALTER TABLE "document_usage_ledger" ADD CONSTRAINT "document_usage_ledger_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "document_usage_ledger_org_key_doc_uidx" ON "document_usage_ledger" USING btree ("org_id","quota_key","document_id");--> statement-breakpoint
CREATE INDEX "document_usage_ledger_org_key_period_idx" ON "document_usage_ledger" USING btree ("org_id","quota_key","period");