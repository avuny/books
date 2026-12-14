CREATE TABLE "hr_leave_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"paid" boolean NOT NULL,
	"requires_attachment" boolean DEFAULT false NOT NULL,
	"max_consecutive_days" integer,
	"accrual_rule_ref" text,
	"carry_over_rule" jsonb DEFAULT '{"mode":"NONE"}'::jsonb NOT NULL,
	"restriction" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_leave_type_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_leave_type_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_leave_type_status" CHECK ("hr_leave_types"."status" IN ('DRAFT', 'ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_leave_type_code_len" CHECK (char_length("hr_leave_types"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_leave_type_name_en_len" CHECK (char_length("hr_leave_types"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_leave_type_name_ar_len" CHECK (char_length("hr_leave_types"."name_ar") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_leave_type_max_consecutive_days" CHECK ("hr_leave_types"."max_consecutive_days" IS NULL OR "hr_leave_types"."max_consecutive_days" >= 1),
	CONSTRAINT "ck_hr_leave_type_accrual_rule_ref_len" CHECK (char_length("hr_leave_types"."accrual_rule_ref") BETWEEN 1 AND 128)
);
--> statement-breakpoint
CREATE TABLE "hr_leave_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"grade_id" uuid,
	"branch_id" uuid,
	"contract_type" text,
	"entitlement_days" numeric(10, 2) NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_leave_policy_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_leave_policy_entitlement_days" CHECK ("hr_leave_policies"."entitlement_days" >= 0),
	CONSTRAINT "ck_hr_leave_policy_contract_type_len" CHECK (char_length("hr_leave_policies"."contract_type") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_leave_policy_dates_order" CHECK ("hr_leave_policies"."effective_to" IS NULL OR "hr_leave_policies"."effective_to" >= "hr_leave_policies"."effective_from")
);
--> statement-breakpoint
CREATE TABLE "hr_leave_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"days" numeric(10, 2) NOT NULL,
	"reason" text NOT NULL,
	"effective_date" date NOT NULL,
	"period" text,
	"request_id" uuid,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_leave_ledger_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_leave_ledger_kind" CHECK ("hr_leave_ledger"."kind" IN ('ACCRUAL', 'USAGE', 'ADJUSTMENT', 'EXPIRY', 'CARRY_OVER')),
	CONSTRAINT "ck_hr_leave_ledger_days_nonzero" CHECK ("hr_leave_ledger"."days" <> 0),
	CONSTRAINT "ck_hr_leave_ledger_reason_len" CHECK (char_length("hr_leave_ledger"."reason") BETWEEN 1 AND 500),
	CONSTRAINT "ck_hr_leave_ledger_period_len" CHECK (char_length("hr_leave_ledger"."period") BETWEEN 1 AND 16),
	CONSTRAINT "ck_hr_leave_ledger_idempotency_key_len" CHECK (char_length("hr_leave_ledger"."idempotency_key") BETWEEN 1 AND 128)
);
--> statement-breakpoint
CREATE TABLE "hr_leave_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"leave_type_id" uuid NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"half_day_start" boolean DEFAULT false NOT NULL,
	"half_day_end" boolean DEFAULT false NOT NULL,
	"days_computed" numeric(10, 2) NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"requested_by" uuid NOT NULL,
	"approver_chain" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"decided_by" uuid,
	"reason" text,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_leave_request_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_leave_request_status" CHECK ("hr_leave_requests"."status" IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
	CONSTRAINT "ck_hr_leave_request_days_computed" CHECK ("hr_leave_requests"."days_computed" > 0),
	CONSTRAINT "ck_hr_leave_request_dates_order" CHECK ("hr_leave_requests"."end_date" >= "hr_leave_requests"."start_date"),
	CONSTRAINT "ck_hr_leave_request_reason_len" CHECK (char_length("hr_leave_requests"."reason") BETWEEN 0 AND 500),
	CONSTRAINT "ck_hr_leave_request_decision_note_len" CHECK (char_length("hr_leave_requests"."decision_note") BETWEEN 0 AND 500)
);
--> statement-breakpoint
ALTER TABLE "hr_leave_types" ADD CONSTRAINT "hr_leave_types_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_policies" ADD CONSTRAINT "hr_leave_policies_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_ledger" ADD CONSTRAINT "hr_leave_ledger_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_leave_requests" ADD CONSTRAINT "hr_leave_requests_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_leave_type_org_status" ON "hr_leave_types" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_type_org_created" ON "hr_leave_types" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_policy_org_leave_type" ON "hr_leave_policies" USING btree ("org_id","leave_type_id");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_policy_org_leave_type_effective" ON "hr_leave_policies" USING btree ("org_id","leave_type_id","effective_from");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_policy_org_created" ON "hr_leave_policies" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_hr_leave_ledger_org_idempotency_key" ON "hr_leave_ledger" USING btree ("org_id","idempotency_key") WHERE "hr_leave_ledger"."idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_hr_leave_ledger_org_employee_type" ON "hr_leave_ledger" USING btree ("org_id","employee_id","leave_type_id");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_ledger_org_created" ON "hr_leave_ledger" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_request_org_employee" ON "hr_leave_requests" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_request_org_status" ON "hr_leave_requests" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_request_org_employee_start" ON "hr_leave_requests" USING btree ("org_id","employee_id","start_date");--> statement-breakpoint
CREATE INDEX "ix_hr_leave_request_org_created" ON "hr_leave_requests" USING btree ("org_id","created_at");
