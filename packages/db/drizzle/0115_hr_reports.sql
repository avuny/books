CREATE TABLE "hr_report_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"month" date NOT NULL,
	"version" integer NOT NULL,
	"status" text DEFAULT 'CAPTURED' NOT NULL,
	"entry_count" integer DEFAULT 0 NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_report_snapshot_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_report_snapshot_org_month_version" UNIQUE("org_id","month","version"),
	CONSTRAINT "ck_hr_report_snapshot_status" CHECK ("hr_report_snapshots"."status" IN ('CAPTURED')),
	CONSTRAINT "ck_hr_report_snapshot_version" CHECK ("hr_report_snapshots"."version" >= 1),
	CONSTRAINT "ck_hr_report_snapshot_entry_count" CHECK ("hr_report_snapshots"."entry_count" >= 0),
	CONSTRAINT "ck_hr_report_snapshot_month_start" CHECK (extract(day from "hr_report_snapshots"."month") = 1)
);
--> statement-breakpoint
CREATE TABLE "hr_report_snapshot_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"department_id" uuid,
	"branch_id" uuid,
	"manager_id" uuid,
	"status" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_report_snapshot_entry_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_report_snapshot_entry_snapshot_employee" UNIQUE("snapshot_id","employee_id"),
	CONSTRAINT "ck_hr_report_snapshot_entry_status" CHECK ("hr_report_snapshot_entries"."status" IN ('ACTIVE', 'ON_LEAVE', 'SUSPENDED'))
);
--> statement-breakpoint
ALTER TABLE "hr_report_snapshots" ADD CONSTRAINT "hr_report_snapshots_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_report_snapshot_entries" ADD CONSTRAINT "hr_report_snapshot_entries_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_report_snapshot_org_month" ON "hr_report_snapshots" USING btree ("org_id","month");--> statement-breakpoint
CREATE INDEX "ix_hr_report_snapshot_entry_org_snapshot" ON "hr_report_snapshot_entries" USING btree ("org_id","snapshot_id");--> statement-breakpoint
CREATE INDEX "ix_hr_report_snapshot_entry_org_snapshot_department" ON "hr_report_snapshot_entries" USING btree ("org_id","snapshot_id","department_id");--> statement-breakpoint
CREATE INDEX "ix_hr_report_snapshot_entry_org_snapshot_branch" ON "hr_report_snapshot_entries" USING btree ("org_id","snapshot_id","branch_id");--> statement-breakpoint
CREATE INDEX "ix_hr_report_snapshot_entry_org_employee" ON "hr_report_snapshot_entries" USING btree ("org_id","employee_id");
