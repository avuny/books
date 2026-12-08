CREATE TABLE "organization_payment_methods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"method_key" text NOT NULL,
	"country_code" text,
	"family" text NOT NULL,
	"direction" text NOT NULL,
	"channels" text[] NOT NULL,
	"label_en" text NOT NULL,
	"label_ar" text NOT NULL,
	"reference_required" boolean DEFAULT false NOT NULL,
	"confirmation_policy" text DEFAULT 'manual' NOT NULL,
	"eligible_account_kinds" text[] NOT NULL,
	"legacy_method" text,
	"provider_key" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"is_custom" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_organization_payment_method_key_fmt" CHECK ("organization_payment_methods"."method_key" ~ '^[a-z][a-z0-9_-]*$'),
	CONSTRAINT "ck_organization_payment_method_text_len" CHECK (char_length("organization_payment_methods"."method_key") BETWEEN 1 AND 64 and char_length("organization_payment_methods"."label_en") BETWEEN 1 AND 100 and char_length("organization_payment_methods"."label_ar") BETWEEN 1 AND 100 and ("organization_payment_methods"."provider_key" is null or char_length("organization_payment_methods"."provider_key") BETWEEN 1 AND 64)),
	CONSTRAINT "ck_organization_payment_method_country_code" CHECK ("organization_payment_methods"."country_code" is null or "organization_payment_methods"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "ck_organization_payment_method_family" CHECK ("organization_payment_methods"."family" in ('cash', 'bank_transfer', 'card', 'mobile_wallet', 'cheque', 'payment_provider', 'voucher', 'other')),
	CONSTRAINT "ck_organization_payment_method_direction" CHECK ("organization_payment_methods"."direction" in ('in', 'out', 'both')),
	CONSTRAINT "ck_organization_payment_method_confirmation_policy" CHECK ("organization_payment_methods"."confirmation_policy" in ('manual', 'provider')),
	CONSTRAINT "ck_organization_payment_method_legacy_method" CHECK ("organization_payment_methods"."legacy_method" is null or "organization_payment_methods"."legacy_method" in ('cash', 'bank')),
	CONSTRAINT "ck_organization_payment_method_channels" CHECK ("organization_payment_methods"."channels" <@ ARRAY['pos', 'web', 'back_office', 'portal']::text[] and cardinality("organization_payment_methods"."channels") >= 1),
	CONSTRAINT "ck_organization_payment_method_eligible_kinds" CHECK ("organization_payment_methods"."eligible_account_kinds" <@ ARRAY['cash', 'bank', 'clearing']::text[] and cardinality("organization_payment_methods"."eligible_account_kinds") >= 1)
);
--> statement-breakpoint
CREATE TABLE "payment_method_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"method_key" text NOT NULL,
	"country_code" text,
	"family" text NOT NULL,
	"direction" text NOT NULL,
	"channels" text[] NOT NULL,
	"label_en" text NOT NULL,
	"label_ar" text NOT NULL,
	"reference_required" boolean DEFAULT false NOT NULL,
	"confirmation_policy" text DEFAULT 'manual' NOT NULL,
	"eligible_account_kinds" text[] NOT NULL,
	"legacy_method" text,
	"provider_key" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_payment_method_definition_key_fmt" CHECK ("payment_method_definitions"."method_key" ~ '^[a-z][a-z0-9_-]*$'),
	CONSTRAINT "ck_payment_method_definition_text_len" CHECK (char_length("payment_method_definitions"."method_key") BETWEEN 1 AND 64 and char_length("payment_method_definitions"."label_en") BETWEEN 1 AND 100 and char_length("payment_method_definitions"."label_ar") BETWEEN 1 AND 100 and ("payment_method_definitions"."provider_key" is null or char_length("payment_method_definitions"."provider_key") BETWEEN 1 AND 64)),
	CONSTRAINT "ck_payment_method_definition_country_code" CHECK ("payment_method_definitions"."country_code" is null or "payment_method_definitions"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "ck_payment_method_definition_family" CHECK ("payment_method_definitions"."family" in ('cash', 'bank_transfer', 'card', 'mobile_wallet', 'cheque', 'payment_provider', 'voucher', 'other')),
	CONSTRAINT "ck_payment_method_definition_direction" CHECK ("payment_method_definitions"."direction" in ('in', 'out', 'both')),
	CONSTRAINT "ck_payment_method_definition_confirmation_policy" CHECK ("payment_method_definitions"."confirmation_policy" in ('manual', 'provider')),
	CONSTRAINT "ck_payment_method_definition_legacy_method" CHECK ("payment_method_definitions"."legacy_method" is null or "payment_method_definitions"."legacy_method" in ('cash', 'bank')),
	CONSTRAINT "ck_payment_method_definition_channels" CHECK ("payment_method_definitions"."channels" <@ ARRAY['pos', 'web', 'back_office', 'portal']::text[] and cardinality("payment_method_definitions"."channels") >= 1),
	CONSTRAINT "ck_payment_method_definition_eligible_kinds" CHECK ("payment_method_definitions"."eligible_account_kinds" <@ ARRAY['cash', 'bank', 'clearing']::text[] and cardinality("payment_method_definitions"."eligible_account_kinds") >= 1)
);
--> statement-breakpoint
ALTER TABLE "organization_payment_methods" ADD CONSTRAINT "organization_payment_methods_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_organization_payment_method_org_key" ON "organization_payment_methods" USING btree ("org_id","method_key");--> statement-breakpoint
CREATE INDEX "ix_organization_payment_method_org" ON "organization_payment_methods" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_method_definition_country_key" ON "payment_method_definitions" USING btree ("country_code","method_key") WHERE "payment_method_definitions"."country_code" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_method_definition_generic_key" ON "payment_method_definitions" USING btree ("method_key") WHERE "payment_method_definitions"."country_code" is null;--> statement-breakpoint
CREATE INDEX "ix_payment_method_definition_country" ON "payment_method_definitions" USING btree ("country_code");