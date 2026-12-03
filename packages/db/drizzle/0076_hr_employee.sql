CREATE TABLE "hr_employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"first_name_en" text NOT NULL,
	"last_name_en" text NOT NULL,
	"first_name_ar" text NOT NULL,
	"last_name_ar" text NOT NULL,
	"national_id" text,
	"birth_date" date,
	"hire_date" date NOT NULL,
	"termination_date" date,
	"department_id" uuid,
	"position_id" uuid,
	"branch_id" uuid,
	"manager_id" uuid,
	"user_id" uuid,
	"party_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_employee_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_employee_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_employee_status" CHECK ("hr_employees"."status" IN ('DRAFT', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'TERMINATED')),
	CONSTRAINT "ck_hr_employee_code_len" CHECK (char_length("hr_employees"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_employee_first_name_en_len" CHECK (char_length("hr_employees"."first_name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_employee_last_name_en_len" CHECK (char_length("hr_employees"."last_name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_employee_first_name_ar_len" CHECK (char_length("hr_employees"."first_name_ar") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_employee_last_name_ar_len" CHECK (char_length("hr_employees"."last_name_ar") BETWEEN 1 AND 150)
);
--> statement-breakpoint
CREATE TABLE "hr_employee_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"type" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"probation_end_date" date,
	"work_schedule_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_employee_contract_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_employee_contract_type_len" CHECK (char_length("hr_employee_contracts"."type") BETWEEN 1 AND 32)
);
--> statement-breakpoint
CREATE TABLE "hr_employee_job_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"effective_date" date NOT NULL,
	"changed_field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"reason" text,
	"actor_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_employee_job_history_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "hr_employee_emergency_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"name" text NOT NULL,
	"relationship" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_employee_emergency_contact_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "hr_employee_bank_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"bank_name" text NOT NULL,
	"account_number" text NOT NULL,
	"iban" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_employee_bank_account_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "hr_employees" ADD CONSTRAINT "hr_employees_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_contracts" ADD CONSTRAINT "hr_employee_contracts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_job_history" ADD CONSTRAINT "hr_employee_job_history_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_emergency_contacts" ADD CONSTRAINT "hr_employee_emergency_contacts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_employee_bank_accounts" ADD CONSTRAINT "hr_employee_bank_accounts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_employee_org_status" ON "hr_employees" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_employee_org_created" ON "hr_employees" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_employee_contract_org_employee_start" ON "hr_employee_contracts" USING btree ("org_id","employee_id","start_date");--> statement-breakpoint
CREATE INDEX "ix_hr_employee_job_history_org_employee_effective" ON "hr_employee_job_history" USING btree ("org_id","employee_id","effective_date");--> statement-breakpoint
CREATE INDEX "ix_hr_employee_emergency_contact_org_employee" ON "hr_employee_emergency_contacts" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_employee_bank_account_org_employee" ON "hr_employee_bank_accounts" USING btree ("org_id","employee_id");
