CREATE TABLE "crm_leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"company_name" text,
	"contact_name" text NOT NULL,
	"email" text,
	"phone" text,
	"source" text,
	"status" text DEFAULT 'NEW' NOT NULL,
	"disqualified_reason" text,
	"converted_party_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_crm_lead_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_crm_lead_status" CHECK ("crm_leads"."status" IN ('NEW', 'CONTACTED', 'QUALIFIED', 'DISQUALIFIED', 'CONVERTED')),
	CONSTRAINT "ck_crm_lead_source" CHECK ("crm_leads"."source" IS NULL OR "crm_leads"."source" IN ('WEBSITE', 'REFERRAL', 'WALK_IN', 'PHONE', 'SOCIAL', 'EVENT', 'OTHER')),
	CONSTRAINT "ck_crm_lead_company_name_len" CHECK (char_length("crm_leads"."company_name") BETWEEN 1 AND 150),
	CONSTRAINT "ck_crm_lead_contact_name_len" CHECK (char_length("crm_leads"."contact_name") BETWEEN 1 AND 150),
	CONSTRAINT "ck_crm_lead_email_len" CHECK (char_length("crm_leads"."email") BETWEEN 1 AND 254),
	CONSTRAINT "ck_crm_lead_phone_len" CHECK (char_length("crm_leads"."phone") BETWEEN 1 AND 32),
	CONSTRAINT "ck_crm_lead_disqualified_reason_len" CHECK (char_length("crm_leads"."disqualified_reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_leads" ADD CONSTRAINT "crm_leads_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_crm_lead_org_status" ON "crm_leads" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_crm_lead_org_owner" ON "crm_leads" USING btree ("org_id","owner_id");--> statement-breakpoint
CREATE INDEX "ix_crm_lead_org_created" ON "crm_leads" USING btree ("org_id","created_at");