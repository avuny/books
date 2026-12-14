CREATE TABLE "tax_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"kind" text NOT NULL,
	"direction" text NOT NULL,
	"behavior" text NOT NULL,
	"withholding_base" text,
	"recoverable" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"source_ref" text,
	"system_key" text,
	"signed_off_by" uuid,
	"signed_off_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_code_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_tax_code_code_len" CHECK (char_length("tax_codes"."code") BETWEEN 1 AND 40),
	CONSTRAINT "ck_tax_code_name_en_len" CHECK (char_length("tax_codes"."name_en") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_code_name_ar_len" CHECK (char_length("tax_codes"."name_ar") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_code_source_ref_len" CHECK ("tax_codes"."source_ref" IS NULL OR char_length("tax_codes"."source_ref") BETWEEN 1 AND 500),
	CONSTRAINT "ck_tax_code_kind" CHECK ("tax_codes"."kind" IN ('VAT', 'WITHHOLDING', 'INCOME', 'TABLE', 'STAMP', 'OTHER')),
	CONSTRAINT "ck_tax_code_direction" CHECK ("tax_codes"."direction" IN ('SALES', 'PURCHASES', 'BOTH', 'PAYROLL')),
	CONSTRAINT "ck_tax_code_behavior" CHECK ("tax_codes"."behavior" IN ('ADDED', 'INCLUDED', 'WITHHELD', 'EXEMPT', 'ZERO_RATED')),
	CONSTRAINT "ck_tax_code_status" CHECK ("tax_codes"."status" IN ('DRAFT', 'ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_tax_code_withholding_base" CHECK (("tax_codes"."behavior" = 'WITHHELD' AND "tax_codes"."withholding_base" IN ('NET', 'GROSS')) OR ("tax_codes"."behavior" <> 'WITHHELD' AND "tax_codes"."withholding_base" IS NULL)),
	CONSTRAINT "ck_tax_code_active_signoff" CHECK ("tax_codes"."status" <> 'ACTIVE' OR "tax_codes"."kind" = 'OTHER' OR ("tax_codes"."signed_off_by" IS NOT NULL AND "tax_codes"."signed_off_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "tax_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"tax_code_id" uuid NOT NULL,
	"rate_bps" integer NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_rate_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_tax_rate_code_from" UNIQUE("org_id","tax_code_id","effective_from"),
	CONSTRAINT "ck_tax_rate_bps" CHECK ("tax_rates"."rate_bps" BETWEEN 0 AND 10000),
	CONSTRAINT "ck_tax_rate_range" CHECK ("tax_rates"."effective_to" IS NULL OR "tax_rates"."effective_to" > "tax_rates"."effective_from"),
	CONSTRAINT "ck_tax_rate_note_len" CHECK ("tax_rates"."note" IS NULL OR char_length("tax_rates"."note") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "tax_classes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_class_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_tax_class_kind" CHECK ("tax_classes"."kind" IN ('ITEM', 'PARTY')),
	CONSTRAINT "ck_tax_class_code_len" CHECK (char_length("tax_classes"."code") BETWEEN 1 AND 40),
	CONSTRAINT "ck_tax_class_name_en_len" CHECK (char_length("tax_classes"."name_en") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_class_name_ar_len" CHECK (char_length("tax_classes"."name_ar") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "tax_group_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"tax_code_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"base" text DEFAULT 'NET' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_group_member_position" UNIQUE("org_id","group_id","position"),
	CONSTRAINT "ux_tax_group_member_code" UNIQUE("org_id","group_id","tax_code_id"),
	CONSTRAINT "ck_tax_group_member_position" CHECK ("tax_group_members"."position" BETWEEN 0 AND 7),
	CONSTRAINT "ck_tax_group_member_base" CHECK ("tax_group_members"."base" IN ('NET', 'NET_PLUS_PREVIOUS'))
);
--> statement-breakpoint
CREATE TABLE "tax_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_group_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_tax_group_code_len" CHECK (char_length("tax_groups"."code") BETWEEN 1 AND 40),
	CONSTRAINT "ck_tax_group_name_en_len" CHECK (char_length("tax_groups"."name_en") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_group_name_ar_len" CHECK (char_length("tax_groups"."name_ar") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_group_status" CHECK ("tax_groups"."status" IN ('DRAFT', 'ACTIVE', 'INACTIVE'))
);
--> statement-breakpoint
CREATE TABLE "tax_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"document_type" text NOT NULL,
	"document_id" uuid NOT NULL,
	"line_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"tax_code_id" uuid NOT NULL,
	"rate_version_id" uuid,
	"rate_bps" integer NOT NULL,
	"behavior" text NOT NULL,
	"base_minor" bigint NOT NULL,
	"tax_minor" bigint NOT NULL,
	"recoverable" boolean NOT NULL,
	"tax_date" date NOT NULL,
	"posted_journal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_line_doc_line_component" UNIQUE("org_id","document_type","document_id","line_id","position"),
	CONSTRAINT "ck_tax_line_document_type" CHECK ("tax_lines"."document_type" IN ('SALES_ORDER', 'SALES_INVOICE', 'SALES_CREDIT_NOTE', 'PURCHASE_ORDER', 'PURCHASE_RECEIPT', 'VENDOR_BILL', 'SUPPLIER_CREDIT_NOTE', 'EXPENSE', 'PAYROLL')),
	CONSTRAINT "ck_tax_line_behavior" CHECK ("tax_lines"."behavior" IN ('ADDED', 'INCLUDED', 'WITHHELD', 'EXEMPT', 'ZERO_RATED')),
	CONSTRAINT "ck_tax_line_rate_bps" CHECK ("tax_lines"."rate_bps" BETWEEN 0 AND 10000),
	CONSTRAINT "ck_tax_line_position" CHECK ("tax_lines"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "tax_party_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	"registration_number" text,
	"tax_office" text,
	"party_class_id" uuid,
	"withholding_applies" boolean DEFAULT false NOT NULL,
	"exemption_reference" text,
	"exemption_valid_from" date,
	"exemption_valid_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_party_profile_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_tax_party_profile_party" UNIQUE("org_id","party_id"),
	CONSTRAINT "ck_tax_party_profile_reg_len" CHECK ("tax_party_profiles"."registration_number" IS NULL OR char_length("tax_party_profiles"."registration_number") BETWEEN 1 AND 60),
	CONSTRAINT "ck_tax_party_profile_office_len" CHECK ("tax_party_profiles"."tax_office" IS NULL OR char_length("tax_party_profiles"."tax_office") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_party_profile_cert_len" CHECK ("tax_party_profiles"."exemption_reference" IS NULL OR char_length("tax_party_profiles"."exemption_reference") BETWEEN 1 AND 120),
	CONSTRAINT "ck_tax_party_profile_cert_range" CHECK ("tax_party_profiles"."exemption_valid_from" IS NULL OR "tax_party_profiles"."exemption_valid_to" IS NULL OR "tax_party_profiles"."exemption_valid_to" >= "tax_party_profiles"."exemption_valid_from")
);
--> statement-breakpoint
CREATE TABLE "tax_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"rounding_mode" text DEFAULT 'PER_LINE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_policy_org" UNIQUE("org_id"),
	CONSTRAINT "ck_tax_policy_rounding_mode" CHECK ("tax_policies"."rounding_mode" IN ('PER_LINE', 'PER_DOCUMENT'))
);
--> statement-breakpoint
CREATE TABLE "tax_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"priority" integer NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"direction" text,
	"document_type" text,
	"region" text,
	"item_class_id" uuid,
	"party_class_id" uuid,
	"result_tax_code_id" uuid,
	"result_tax_group_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_tax_rule_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_tax_rule_org_priority" UNIQUE("org_id","priority"),
	CONSTRAINT "ck_tax_rule_priority" CHECK ("tax_rules"."priority" >= 0),
	CONSTRAINT "ck_tax_rule_range" CHECK ("tax_rules"."effective_to" IS NULL OR "tax_rules"."effective_to" > "tax_rules"."effective_from"),
	CONSTRAINT "ck_tax_rule_direction" CHECK ("tax_rules"."direction" IS NULL OR "tax_rules"."direction" IN ('SALES', 'PURCHASES', 'BOTH', 'PAYROLL')),
	CONSTRAINT "ck_tax_rule_document_type" CHECK ("tax_rules"."document_type" IS NULL OR "tax_rules"."document_type" IN ('SALES_ORDER', 'SALES_INVOICE', 'SALES_CREDIT_NOTE', 'PURCHASE_ORDER', 'PURCHASE_RECEIPT', 'VENDOR_BILL', 'SUPPLIER_CREDIT_NOTE', 'EXPENSE', 'PAYROLL')),
	CONSTRAINT "ck_tax_rule_region_len" CHECK ("tax_rules"."region" IS NULL OR char_length("tax_rules"."region") BETWEEN 1 AND 60),
	CONSTRAINT "ck_tax_rule_result" CHECK (("tax_rules"."result_tax_code_id" IS NOT NULL AND "tax_rules"."result_tax_group_id" IS NULL) OR ("tax_rules"."result_tax_code_id" IS NULL AND "tax_rules"."result_tax_group_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "tax_codes" ADD CONSTRAINT "tax_codes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rates" ADD CONSTRAINT "tax_rates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rates" ADD CONSTRAINT "fk_tax_rate_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_classes" ADD CONSTRAINT "tax_classes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_group_members" ADD CONSTRAINT "tax_group_members_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_group_members" ADD CONSTRAINT "fk_tax_group_member_group" FOREIGN KEY ("org_id","group_id") REFERENCES "public"."tax_groups"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_group_members" ADD CONSTRAINT "fk_tax_group_member_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_groups" ADD CONSTRAINT "tax_groups_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_lines" ADD CONSTRAINT "tax_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_lines" ADD CONSTRAINT "fk_tax_line_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_lines" ADD CONSTRAINT "fk_tax_line_rate" FOREIGN KEY ("org_id","rate_version_id") REFERENCES "public"."tax_rates"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_party_profiles" ADD CONSTRAINT "tax_party_profiles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_party_profiles" ADD CONSTRAINT "fk_tax_party_profile_party" FOREIGN KEY ("org_id","party_id") REFERENCES "public"."parties"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_party_profiles" ADD CONSTRAINT "fk_tax_party_profile_class" FOREIGN KEY ("org_id","party_class_id") REFERENCES "public"."tax_classes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_policies" ADD CONSTRAINT "tax_policies_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rules" ADD CONSTRAINT "tax_rules_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rules" ADD CONSTRAINT "fk_tax_rule_item_class" FOREIGN KEY ("org_id","item_class_id") REFERENCES "public"."tax_classes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rules" ADD CONSTRAINT "fk_tax_rule_party_class" FOREIGN KEY ("org_id","party_class_id") REFERENCES "public"."tax_classes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rules" ADD CONSTRAINT "fk_tax_rule_code" FOREIGN KEY ("org_id","result_tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tax_rules" ADD CONSTRAINT "fk_tax_rule_group" FOREIGN KEY ("org_id","result_tax_group_id") REFERENCES "public"."tax_groups"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_tax_code_org_code" ON "tax_codes" USING btree ("org_id",lower("code"));--> statement-breakpoint
CREATE UNIQUE INDEX "ux_tax_code_org_system_key" ON "tax_codes" USING btree ("org_id","system_key") WHERE "tax_codes"."system_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_tax_code_org_status" ON "tax_codes" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_tax_rate_code_open" ON "tax_rates" USING btree ("org_id","tax_code_id") WHERE "tax_rates"."effective_to" IS NULL;--> statement-breakpoint
CREATE INDEX "ix_tax_rate_code_from" ON "tax_rates" USING btree ("org_id","tax_code_id","effective_from");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_tax_class_org_kind_code" ON "tax_classes" USING btree ("org_id","kind",lower("code"));--> statement-breakpoint
CREATE INDEX "ix_tax_group_member_code" ON "tax_group_members" USING btree ("org_id","tax_code_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_tax_group_org_code" ON "tax_groups" USING btree ("org_id",lower("code"));--> statement-breakpoint
CREATE INDEX "ix_tax_line_doc" ON "tax_lines" USING btree ("org_id","document_type","document_id");--> statement-breakpoint
CREATE INDEX "ix_tax_line_code_date" ON "tax_lines" USING btree ("org_id","tax_code_id","tax_date");