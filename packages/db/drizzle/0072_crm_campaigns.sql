CREATE TABLE "crm_campaign_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"lead_id" uuid,
	"party_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_crm_campaign_recipient_one_addressee" CHECK (("crm_campaign_recipients"."lead_id" IS NOT NULL AND "crm_campaign_recipients"."party_id" IS NULL) OR ("crm_campaign_recipients"."lead_id" IS NULL AND "crm_campaign_recipients"."party_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "crm_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"channel" text NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"start_date" date,
	"end_date" date,
	"cost_minor" bigint,
	"currency_code" char(3),
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_crm_campaign_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_crm_campaign_status" CHECK ("crm_campaigns"."status" IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
	CONSTRAINT "ck_crm_campaign_channel" CHECK ("crm_campaigns"."channel" IN ('EMAIL', 'SOCIAL_MEDIA', 'EVENT', 'ADVERTISING', 'REFERRAL', 'OTHER')),
	CONSTRAINT "ck_crm_campaign_name_len" CHECK (char_length("crm_campaigns"."name") BETWEEN 1 AND 200),
	CONSTRAINT "ck_crm_campaign_dates" CHECK ("crm_campaigns"."end_date" IS NULL OR "crm_campaigns"."start_date" IS NULL OR "crm_campaigns"."end_date" >= "crm_campaigns"."start_date"),
	CONSTRAINT "ck_crm_campaign_cost_currency" CHECK (("crm_campaigns"."cost_minor" IS NULL AND "crm_campaigns"."currency_code" IS NULL) OR ("crm_campaigns"."cost_minor" IS NOT NULL AND "crm_campaigns"."currency_code" IS NOT NULL)),
	CONSTRAINT "ck_crm_campaign_cost_non_negative" CHECK ("crm_campaigns"."cost_minor" IS NULL OR "crm_campaigns"."cost_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "crm_leads" ADD COLUMN "campaign_id" uuid;--> statement-breakpoint
ALTER TABLE "crm_campaign_recipients" ADD CONSTRAINT "crm_campaign_recipients_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_campaign_recipients" ADD CONSTRAINT "fk_crm_campaign_recipient_org_campaign" FOREIGN KEY ("org_id","campaign_id") REFERENCES "public"."crm_campaigns"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_campaigns" ADD CONSTRAINT "crm_campaigns_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_campaigns" ADD CONSTRAINT "crm_campaigns_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_crm_campaign_recipient_org_campaign" ON "crm_campaign_recipients" USING btree ("org_id","campaign_id");--> statement-breakpoint
CREATE INDEX "ix_crm_campaign_recipient_org_lead" ON "crm_campaign_recipients" USING btree ("org_id","lead_id");--> statement-breakpoint
CREATE INDEX "ix_crm_campaign_recipient_org_party" ON "crm_campaign_recipients" USING btree ("org_id","party_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_crm_campaign_recipient_campaign_lead" ON "crm_campaign_recipients" USING btree ("campaign_id","lead_id") WHERE "crm_campaign_recipients"."lead_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_crm_campaign_recipient_campaign_party" ON "crm_campaign_recipients" USING btree ("campaign_id","party_id") WHERE "crm_campaign_recipients"."party_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_crm_campaign_org_status" ON "crm_campaigns" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_crm_campaign_org_created" ON "crm_campaigns" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_crm_lead_org_campaign" ON "crm_leads" USING btree ("org_id","campaign_id");