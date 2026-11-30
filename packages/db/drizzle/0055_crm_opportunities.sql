CREATE TABLE "crm_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"lead_id" uuid NOT NULL,
	"party_id" uuid,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"amount_minor" bigint DEFAULT 0 NOT NULL,
	"currency_code" char(3) NOT NULL,
	"stage" text DEFAULT 'PROSPECTING' NOT NULL,
	"expected_close_date" date,
	"lost_reason" text,
	"won_at" timestamp with time zone,
	"lost_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ck_crm_opportunity_stage" CHECK ("crm_opportunities"."stage" IN ('PROSPECTING', 'QUALIFICATION', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST')),
	CONSTRAINT "ck_crm_opportunity_amount_non_negative" CHECK ("crm_opportunities"."amount_minor" >= 0),
	CONSTRAINT "ck_crm_opportunity_title_len" CHECK (char_length("crm_opportunities"."title") BETWEEN 1 AND 150),
	CONSTRAINT "ck_crm_opportunity_lost_reason_len" CHECK (char_length("crm_opportunities"."lost_reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "crm_opportunities_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "fk_crm_opportunity_lead" FOREIGN KEY ("org_id","lead_id") REFERENCES "public"."crm_leads"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_crm_opportunity_org_stage" ON "crm_opportunities" USING btree ("org_id","stage");--> statement-breakpoint
CREATE INDEX "ix_crm_opportunity_org_lead" ON "crm_opportunities" USING btree ("org_id","lead_id");--> statement-breakpoint
CREATE INDEX "ix_crm_opportunity_org_close" ON "crm_opportunities" USING btree ("org_id","expected_close_date");