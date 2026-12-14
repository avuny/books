CREATE TYPE "public"."reconciliation_check" AS ENUM('QUANTITY', 'VALUE', 'LEDGER');--> statement-breakpoint
CREATE TYPE "public"."reconciliation_state" AS ENUM('PASSED', 'MISMATCH', 'NOT_VERIFIED');--> statement-breakpoint
CREATE TABLE "reconciliation_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"check" "reconciliation_check" NOT NULL,
	"state" "reconciliation_state" NOT NULL,
	"row_no" integer,
	"item_id" uuid,
	"warehouse_id" uuid,
	"location_id" uuid,
	"expected" text,
	"posted" text,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "reconciliation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"subject_type" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" "reconciliation_state" NOT NULL,
	"checked_by" uuid,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"rows_checked" integer DEFAULT 0 NOT NULL,
	"passed_count" integer DEFAULT 0 NOT NULL,
	"mismatch_count" integer DEFAULT 0 NOT NULL,
	"not_verified_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ux_reconciliation_run_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "reconciliation_lines" ADD CONSTRAINT "reconciliation_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_lines" ADD CONSTRAINT "fk_reconciliation_line_run" FOREIGN KEY ("org_id","run_id") REFERENCES "public"."reconciliation_runs"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reconciliation_runs" ADD CONSTRAINT "reconciliation_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_reconciliation_line_run" ON "reconciliation_lines" USING btree ("org_id","run_id");--> statement-breakpoint
CREATE INDEX "ix_reconciliation_run_subject" ON "reconciliation_runs" USING btree ("org_id","subject_type","subject_id","checked_at");