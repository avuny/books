ALTER TYPE "public"."account_mapping_key" ADD VALUE 'EMPLOYEE_ADVANCES';--> statement-breakpoint
ALTER TYPE "public"."account_mapping_key" ADD VALUE 'EMPLOYEE_LOANS';--> statement-breakpoint
ALTER TYPE "public"."account_mapping_key" ADD VALUE 'EXPENSE_CLAIMS_PAYABLE';--> statement-breakpoint
ALTER TABLE "attachments" DROP CONSTRAINT "ck_attachment_target_type";--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "ck_attachment_target_type" CHECK ("attachments"."target_type" IN ('sales_invoice', 'vendor_bill', 'item', 'party', 'hr_expense_claim'));--> statement-breakpoint
CREATE TABLE "hr_expense_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"description_en" text,
	"description_ar" text,
	"expense_mapping_key" text,
	"requires_receipt" boolean DEFAULT false NOT NULL,
	"approval_threshold_minor" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_expense_category_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_expense_category_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_expense_category_status" CHECK ("hr_expense_categories"."status" IN ('DRAFT', 'ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_expense_category_code_len" CHECK (char_length("hr_expense_categories"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_expense_category_name_en_len" CHECK (char_length("hr_expense_categories"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_expense_category_name_ar_len" CHECK (char_length("hr_expense_categories"."name_ar") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_expense_category_mapping_key_len" CHECK (char_length("hr_expense_categories"."expense_mapping_key") BETWEEN 1 AND 64),
	CONSTRAINT "ck_hr_expense_category_threshold" CHECK ("hr_expense_categories"."approval_threshold_minor" IS NULL OR "hr_expense_categories"."approval_threshold_minor" > 0)
);
--> statement-breakpoint
CREATE TABLE "hr_expense_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"total_amount_minor" bigint NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"note" text,
	"requested_by" uuid NOT NULL,
	"decided_by" uuid,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"reimbursed_at" timestamp with time zone,
	"reimbursement_method" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_expense_claim_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_expense_claim_status" CHECK ("hr_expense_claims"."status" IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'REIMBURSED')),
	CONSTRAINT "ck_hr_expense_claim_currency" CHECK ("hr_expense_claims"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ck_hr_expense_claim_total_amount" CHECK ("hr_expense_claims"."total_amount_minor" > 0),
	CONSTRAINT "ck_hr_expense_claim_note_len" CHECK (char_length("hr_expense_claims"."note") BETWEEN 0 AND 500),
	CONSTRAINT "ck_hr_expense_claim_decision_note_len" CHECK (char_length("hr_expense_claims"."decision_note") BETWEEN 0 AND 500),
	CONSTRAINT "ck_hr_expense_claim_reimbursement_method" CHECK ("hr_expense_claims"."reimbursement_method" IS NULL OR "hr_expense_claims"."reimbursement_method" IN ('PAYROLL', 'CASH', 'BANK'))
);
--> statement-breakpoint
CREATE TABLE "hr_expense_claim_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"claim_id" uuid NOT NULL,
	"expense_category_id" uuid NOT NULL,
	"expense_date" date NOT NULL,
	"description" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_expense_claim_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_expense_claim_line_amount" CHECK ("hr_expense_claim_lines"."amount_minor" > 0),
	CONSTRAINT "ck_hr_expense_claim_line_description_len" CHECK (char_length("hr_expense_claim_lines"."description") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_advances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"settled_amount_minor" bigint DEFAULT 0 NOT NULL,
	"currency" char(3) NOT NULL,
	"purpose" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"requested_by" uuid NOT NULL,
	"decided_by" uuid,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"given_at" timestamp with time zone,
	"settled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_advance_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_advance_status" CHECK ("hr_advances"."status" IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'GIVEN', 'SETTLED', 'RECOVERED')),
	CONSTRAINT "ck_hr_advance_currency" CHECK ("hr_advances"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ck_hr_advance_amount" CHECK ("hr_advances"."amount_minor" > 0),
	CONSTRAINT "ck_hr_advance_settled_amount" CHECK ("hr_advances"."settled_amount_minor" >= 0 AND "hr_advances"."settled_amount_minor" <= "hr_advances"."amount_minor"),
	CONSTRAINT "ck_hr_advance_purpose_len" CHECK (char_length("hr_advances"."purpose") BETWEEN 1 AND 500),
	CONSTRAINT "ck_hr_advance_decision_note_len" CHECK (char_length("hr_advances"."decision_note") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"principal_minor" bigint NOT NULL,
	"installment_count" integer NOT NULL,
	"currency" char(3) NOT NULL,
	"purpose" text NOT NULL,
	"first_due_date" date NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"requested_by" uuid NOT NULL,
	"decided_by" uuid,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"disbursed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_loan_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_loan_status" CHECK ("hr_loans"."status" IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'DISBURSED', 'REPAID')),
	CONSTRAINT "ck_hr_loan_currency" CHECK ("hr_loans"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ck_hr_loan_principal" CHECK ("hr_loans"."principal_minor" > 0),
	CONSTRAINT "ck_hr_loan_installment_count" CHECK ("hr_loans"."installment_count" BETWEEN 1 AND 120),
	CONSTRAINT "ck_hr_loan_purpose_len" CHECK (char_length("hr_loans"."purpose") BETWEEN 1 AND 500),
	CONSTRAINT "ck_hr_loan_decision_note_len" CHECK (char_length("hr_loans"."decision_note") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_loan_installments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"loan_id" uuid NOT NULL,
	"sequence" integer NOT NULL,
	"due_date" date NOT NULL,
	"amount_minor" bigint NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"paid_at" timestamp with time zone,
	"payroll_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_loan_installment_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_loan_installment_org_loan_sequence" UNIQUE("org_id","loan_id","sequence"),
	CONSTRAINT "ck_hr_loan_installment_status" CHECK ("hr_loan_installments"."status" IN ('PENDING', 'PAID')),
	CONSTRAINT "ck_hr_loan_installment_amount" CHECK ("hr_loan_installments"."amount_minor" > 0),
	CONSTRAINT "ck_hr_loan_installment_sequence" CHECK ("hr_loan_installments"."sequence" >= 1)
);
--> statement-breakpoint
ALTER TABLE "hr_expense_categories" ADD CONSTRAINT "hr_expense_categories_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_expense_claims" ADD CONSTRAINT "hr_expense_claims_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_expense_claim_lines" ADD CONSTRAINT "hr_expense_claim_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_advances" ADD CONSTRAINT "hr_advances_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_loans" ADD CONSTRAINT "hr_loans_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_loan_installments" ADD CONSTRAINT "hr_loan_installments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_expense_category_org_status" ON "hr_expense_categories" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_category_org_created" ON "hr_expense_categories" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_claim_org_employee" ON "hr_expense_claims" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_claim_org_status" ON "hr_expense_claims" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_claim_org_created" ON "hr_expense_claims" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_claim_line_org_claim" ON "hr_expense_claim_lines" USING btree ("org_id","claim_id");--> statement-breakpoint
CREATE INDEX "ix_hr_expense_claim_line_org_created" ON "hr_expense_claim_lines" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_advance_org_employee" ON "hr_advances" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_advance_org_status" ON "hr_advances" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_advance_org_created" ON "hr_advances" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_org_employee" ON "hr_loans" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_org_status" ON "hr_loans" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_org_created" ON "hr_loans" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_installment_org_loan" ON "hr_loan_installments" USING btree ("org_id","loan_id");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_installment_org_loan_due" ON "hr_loan_installments" USING btree ("org_id","loan_id","due_date");--> statement-breakpoint
CREATE INDEX "ix_hr_loan_installment_org_created" ON "hr_loan_installments" USING btree ("org_id","created_at");
