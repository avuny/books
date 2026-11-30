-- The unique on crm_opportunities MUST come first: the
-- fk_crm_activity_opportunity FK below references
-- crm_opportunities (org_id, id), and Postgres rejects the FK (42830)
-- while the unique is missing. drizzle-kit generate emits the unique
-- last (alphabetical table order); it was moved here by hand (ACT-P1).
ALTER TABLE "crm_opportunities" ADD CONSTRAINT "ux_crm_opportunity_org_id" UNIQUE("org_id","id");
--> statement-breakpoint
CREATE TABLE "crm_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"lead_id" uuid,
	"opportunity_id" uuid,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text,
	"due_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"outcome" text,
	"assignee_id" uuid NOT NULL,
	"follow_up_activity_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_crm_activity_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_crm_activity_type" CHECK ("crm_activities"."type" IN ('CALL', 'EMAIL', 'MEETING', 'NOTE', 'TASK')),
	CONSTRAINT "ck_crm_activity_one_parent" CHECK (("crm_activities"."lead_id" IS NULL) <> ("crm_activities"."opportunity_id" IS NULL)),
	CONSTRAINT "ck_crm_activity_task_due" CHECK ("crm_activities"."type" <> 'TASK' OR "crm_activities"."due_at" IS NOT NULL),
	CONSTRAINT "ck_crm_activity_completion_exclusive" CHECK ("crm_activities"."completed_at" IS NULL OR "crm_activities"."cancelled_at" IS NULL),
	CONSTRAINT "ck_crm_activity_title_len" CHECK (char_length("crm_activities"."title") BETWEEN 1 AND 150),
	CONSTRAINT "ck_crm_activity_body_len" CHECK (char_length("crm_activities"."body") BETWEEN 1 AND 2000),
	CONSTRAINT "ck_crm_activity_outcome_len" CHECK (char_length("crm_activities"."outcome") BETWEEN 1 AND 1000)
);
--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_assignee_id_users_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "crm_activities_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "fk_crm_activity_lead" FOREIGN KEY ("org_id","lead_id") REFERENCES "public"."crm_leads"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "fk_crm_activity_opportunity" FOREIGN KEY ("org_id","opportunity_id") REFERENCES "public"."crm_opportunities"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "crm_activities" ADD CONSTRAINT "fk_crm_activity_follow_up" FOREIGN KEY ("org_id","follow_up_activity_id") REFERENCES "public"."crm_activities"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_crm_activity_org_lead" ON "crm_activities" USING btree ("org_id","lead_id");--> statement-breakpoint
CREATE INDEX "ix_crm_activity_org_opportunity" ON "crm_activities" USING btree ("org_id","opportunity_id");--> statement-breakpoint
CREATE INDEX "ix_crm_activity_org_type_due" ON "crm_activities" USING btree ("org_id","type","due_at");--> statement-breakpoint
CREATE INDEX "ix_crm_activity_org_assignee_due" ON "crm_activities" USING btree ("org_id","assignee_id","due_at");
