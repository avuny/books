CREATE TABLE "operational_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"type" text DEFAULT 'store' NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"address_line" text,
	"city" text,
	"region" text,
	"postal_code" text,
	"country_code" text,
	"contact_name" text,
	"contact_phone" text,
	"contact_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_operational_branch_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_operational_branch_code_len" CHECK (char_length("operational_branches"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_operational_branch_code_fmt" CHECK ("operational_branches"."code" = upper("operational_branches"."code") and position('/' in "operational_branches"."code") = 0),
	CONSTRAINT "ck_operational_branch_name_len" CHECK (char_length("operational_branches"."name_en") BETWEEN 1 AND 120
                and char_length("operational_branches"."name_ar") BETWEEN 1 AND 120),
	CONSTRAINT "ck_operational_branch_type" CHECK ("operational_branches"."type" IN ('store', 'distribution_center', 'office', 'showroom', 'workshop', 'other')),
	CONSTRAINT "ck_operational_branch_status" CHECK ("operational_branches"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_operational_branch_address_len" CHECK (("operational_branches"."address_line" is null or char_length("operational_branches"."address_line") <= 200)
                and ("operational_branches"."city" is null or char_length("operational_branches"."city") <= 100)
                and ("operational_branches"."region" is null or char_length("operational_branches"."region") <= 100)
                and ("operational_branches"."postal_code" is null or char_length("operational_branches"."postal_code") <= 20)),
	CONSTRAINT "ck_operational_branch_country_code" CHECK ("operational_branches"."country_code" is null or char_length("operational_branches"."country_code") = 2),
	CONSTRAINT "ck_operational_branch_contact_len" CHECK (("operational_branches"."contact_name" is null or char_length("operational_branches"."contact_name") <= 120)
                and ("operational_branches"."contact_phone" is null or char_length("operational_branches"."contact_phone") <= 40)
                and ("operational_branches"."contact_email" is null or char_length("operational_branches"."contact_email") <= 200))
);
--> statement-breakpoint
ALTER TABLE "operational_branches" ADD CONSTRAINT "operational_branches_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_operational_branch_org_code" ON "operational_branches" USING btree ("org_id",lower("code"));--> statement-breakpoint
CREATE UNIQUE INDEX "ux_operational_branch_org_default" ON "operational_branches" USING btree ("org_id") WHERE "operational_branches"."is_default";--> statement-breakpoint
CREATE INDEX "ix_operational_branch_org_status" ON "operational_branches" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_operational_branch_org_created" ON "operational_branches" USING btree ("org_id","created_at");
