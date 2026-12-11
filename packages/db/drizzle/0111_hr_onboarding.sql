CREATE TABLE "hr_checklist_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"type" text DEFAULT 'ONBOARDING' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"description_en" text,
	"description_ar" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_checklist_template_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_checklist_template_type" CHECK ("hr_checklist_templates"."type" IN ('ONBOARDING', 'OFFBOARDING')),
	CONSTRAINT "ck_hr_checklist_template_name_en_len" CHECK (char_length("hr_checklist_templates"."name_en") BETWEEN 1 AND 120),
	CONSTRAINT "ck_hr_checklist_template_name_ar_len" CHECK (char_length("hr_checklist_templates"."name_ar") BETWEEN 1 AND 120),
	CONSTRAINT "ck_hr_checklist_template_description_en_len" CHECK (char_length("hr_checklist_templates"."description_en") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_checklist_template_description_ar_len" CHECK (char_length("hr_checklist_templates"."description_ar") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "hr_checklist_template_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"owner_role" text NOT NULL,
	"due_offset_days" integer DEFAULT 0 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_required" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_checklist_template_item_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_checklist_template_item_owner_role" CHECK ("hr_checklist_template_items"."owner_role" IN ('EMPLOYEE', 'MANAGER', 'HR', 'IT', 'OTHER')),
	CONSTRAINT "ck_hr_checklist_template_item_title_en_len" CHECK (char_length("hr_checklist_template_items"."title_en") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_checklist_template_item_title_ar_len" CHECK (char_length("hr_checklist_template_items"."title_ar") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_checklist_template_item_due_offset_days" CHECK ("hr_checklist_template_items"."due_offset_days" >= 0),
	CONSTRAINT "ck_hr_checklist_template_item_sort_order" CHECK ("hr_checklist_template_items"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_checklist_instances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"status" text DEFAULT 'NOT_STARTED' NOT NULL,
	"start_date" date NOT NULL,
	"due_date" date,
	"notes" text,
	"completed_at" date,
	"completed_by" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_checklist_instance_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_checklist_instance_status" CHECK ("hr_checklist_instances"."status" IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
	CONSTRAINT "ck_hr_checklist_instance_notes_len" CHECK (char_length("hr_checklist_instances"."notes") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_checklist_instance_completed_at" CHECK (("hr_checklist_instances"."status" = 'COMPLETED' AND "hr_checklist_instances"."completed_at" IS NOT NULL) OR ("hr_checklist_instances"."status" <> 'COMPLETED' AND "hr_checklist_instances"."completed_at" IS NULL)),
	CONSTRAINT "ck_hr_checklist_instance_completed_by" CHECK (("hr_checklist_instances"."status" = 'COMPLETED' AND "hr_checklist_instances"."completed_by" IS NOT NULL) OR ("hr_checklist_instances"."status" <> 'COMPLETED' AND "hr_checklist_instances"."completed_by" IS NULL)),
	CONSTRAINT "ck_hr_checklist_instance_due_date" CHECK ("hr_checklist_instances"."due_date" IS NULL OR "hr_checklist_instances"."due_date" >= "hr_checklist_instances"."start_date")
);
--> statement-breakpoint
CREATE TABLE "hr_checklist_instance_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"template_item_id" uuid,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"owner_role" text NOT NULL,
	"assignee_user_id" uuid,
	"due_date" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_required" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"note" text,
	"completed_by" uuid,
	"completed_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_checklist_instance_item_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_checklist_instance_item_status" CHECK ("hr_checklist_instance_items"."status" IN ('PENDING', 'COMPLETED', 'SKIPPED')),
	CONSTRAINT "ck_hr_checklist_instance_item_owner_role" CHECK ("hr_checklist_instance_items"."owner_role" IN ('EMPLOYEE', 'MANAGER', 'HR', 'IT', 'OTHER')),
	CONSTRAINT "ck_hr_checklist_instance_item_note_len" CHECK (char_length("hr_checklist_instance_items"."note") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_checklist_instance_item_completed_at" CHECK (("hr_checklist_instance_items"."status" = 'COMPLETED' AND "hr_checklist_instance_items"."completed_at" IS NOT NULL) OR ("hr_checklist_instance_items"."status" <> 'COMPLETED' AND "hr_checklist_instance_items"."completed_at" IS NULL)),
	CONSTRAINT "ck_hr_checklist_instance_item_completed_by" CHECK (("hr_checklist_instance_items"."status" = 'COMPLETED' AND "hr_checklist_instance_items"."completed_by" IS NOT NULL) OR ("hr_checklist_instance_items"."status" <> 'COMPLETED' AND "hr_checklist_instance_items"."completed_by" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "hr_asset_handovers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"instance_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"handed_by" uuid,
	"handed_at" timestamp with time zone,
	"note" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_asset_handover_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_asset_handover_status" CHECK ("hr_asset_handovers"."status" IN ('PENDING', 'HANDED_OVER')),
	CONSTRAINT "ck_hr_asset_handover_handed_at" CHECK (("hr_asset_handovers"."status" = 'HANDED_OVER' AND "hr_asset_handovers"."handed_at" IS NOT NULL) OR ("hr_asset_handovers"."status" <> 'HANDED_OVER' AND "hr_asset_handovers"."handed_at" IS NULL)),
	CONSTRAINT "ck_hr_asset_handover_handed_by" CHECK (("hr_asset_handovers"."status" = 'HANDED_OVER' AND "hr_asset_handovers"."handed_by" IS NOT NULL) OR ("hr_asset_handovers"."status" <> 'HANDED_OVER' AND "hr_asset_handovers"."handed_by" IS NULL)),
	CONSTRAINT "ck_hr_asset_handover_note_len" CHECK (char_length("hr_asset_handovers"."note") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "hr_final_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"approval_note" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"posted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_final_settlement_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_final_settlement_status" CHECK ("hr_final_settlements"."status" IN ('DRAFT', 'REVIEWED', 'APPROVED', 'POSTED')),
	CONSTRAINT "ck_hr_final_settlement_approval_note_len" CHECK (char_length("hr_final_settlements"."approval_note") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_final_settlement_reviewed_at" CHECK (("hr_final_settlements"."status" IN ('REVIEWED', 'APPROVED', 'POSTED') AND "hr_final_settlements"."reviewed_at" IS NOT NULL) OR ("hr_final_settlements"."status" = 'DRAFT' AND "hr_final_settlements"."reviewed_at" IS NULL)),
	CONSTRAINT "ck_hr_final_settlement_approved_at" CHECK (("hr_final_settlements"."status" IN ('APPROVED', 'POSTED') AND "hr_final_settlements"."approved_at" IS NOT NULL) OR ("hr_final_settlements"."status" IN ('DRAFT', 'REVIEWED') AND "hr_final_settlements"."approved_at" IS NULL)),
	CONSTRAINT "ck_hr_final_settlement_posted_at" CHECK (("hr_final_settlements"."status" = 'POSTED' AND "hr_final_settlements"."posted_at" IS NOT NULL) OR ("hr_final_settlements"."status" <> 'POSTED' AND "hr_final_settlements"."posted_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "hr_final_settlement_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"settlement_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"source_type" text DEFAULT 'MANUAL' NOT NULL,
	"source_id" uuid,
	"source_data" jsonb,
	"label" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"balance_half_units" integer,
	"is_payable" boolean DEFAULT true NOT NULL,
	"note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_final_settlement_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_final_settlement_line_kind" CHECK ("hr_final_settlement_lines"."kind" IN ('LEAVE_PAYOUT', 'SALARY_TO_DATE', 'LOAN_RECOVERY', 'ADVANCE_RECOVERY', 'OTHER_EARNING', 'OTHER_DEDUCTION')),
	CONSTRAINT "ck_hr_final_settlement_line_source_type" CHECK ("hr_final_settlement_lines"."source_type" IN ('LEAVE_TYPE', 'LOAN', 'ADVANCE', 'MANUAL')),
	CONSTRAINT "ck_hr_final_settlement_line_label_len" CHECK (char_length("hr_final_settlement_lines"."label") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_final_settlement_line_balance_half_units" CHECK ("hr_final_settlement_lines"."balance_half_units" IS NULL OR "hr_final_settlement_lines"."balance_half_units" >= 0),
	CONSTRAINT "ck_hr_final_settlement_line_source_id" CHECK (("hr_final_settlement_lines"."source_type" = 'MANUAL' AND "hr_final_settlement_lines"."source_id" IS NULL) OR ("hr_final_settlement_lines"."source_type" <> 'MANUAL' AND "hr_final_settlement_lines"."source_id" IS NOT NULL)),
	CONSTRAINT "ck_hr_final_settlement_line_note_len" CHECK (char_length("hr_final_settlement_lines"."note") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_final_settlement_line_sort_order" CHECK ("hr_final_settlement_lines"."sort_order" >= 0)
);
--> statement-breakpoint
ALTER TABLE "hr_checklist_templates" ADD CONSTRAINT "hr_checklist_templates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_checklist_template_items" ADD CONSTRAINT "hr_checklist_template_items_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_checklist_instances" ADD CONSTRAINT "hr_checklist_instances_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_checklist_instance_items" ADD CONSTRAINT "hr_checklist_instance_items_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_asset_handovers" ADD CONSTRAINT "hr_asset_handovers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_final_settlements" ADD CONSTRAINT "hr_final_settlements_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_final_settlement_lines" ADD CONSTRAINT "hr_final_settlement_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_template_org_type" ON "hr_checklist_templates" USING btree ("org_id","type");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_template_org_created" ON "hr_checklist_templates" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_template_item_org_template" ON "hr_checklist_template_items" USING btree ("org_id","template_id","sort_order");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_instance_org_employee" ON "hr_checklist_instances" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_instance_org_template" ON "hr_checklist_instances" USING btree ("org_id","template_id");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_instance_org_status_due" ON "hr_checklist_instances" USING btree ("org_id","status","due_date");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_instance_item_org_instance" ON "hr_checklist_instance_items" USING btree ("org_id","instance_id","sort_order");--> statement-breakpoint
CREATE INDEX "ix_hr_checklist_instance_item_org_assignee" ON "hr_checklist_instance_items" USING btree ("org_id","assignee_user_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_asset_handover_org_instance" ON "hr_asset_handovers" USING btree ("org_id","instance_id");--> statement-breakpoint
CREATE INDEX "ix_hr_asset_handover_org_asset_status" ON "hr_asset_handovers" USING btree ("org_id","asset_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_final_settlement_org_employee" ON "hr_final_settlements" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_final_settlement_org_status" ON "hr_final_settlements" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_final_settlement_line_org_settlement" ON "hr_final_settlement_lines" USING btree ("org_id","settlement_id");--> statement-breakpoint
