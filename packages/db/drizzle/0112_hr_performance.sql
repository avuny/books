CREATE TABLE "hr_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"cycle_id" uuid,
	"title" text NOT NULL,
	"target" text,
	"weight_bps" integer DEFAULT 0 NOT NULL,
	"due_date" date,
	"progress" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_goal_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_goal_status" CHECK ("hr_goals"."status" IN ('DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED')),
	CONSTRAINT "ck_hr_goal_title_len" CHECK (char_length("hr_goals"."title") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_goal_target_len" CHECK (char_length("hr_goals"."target") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_goal_weight_bps" CHECK ("hr_goals"."weight_bps" BETWEEN 0 AND 10000),
	CONSTRAINT "ck_hr_goal_progress" CHECK ("hr_goals"."progress" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "hr_review_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"period_start" date NOT NULL,
	"period_end" date NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"template_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_review_cycle_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_review_cycle_status" CHECK ("hr_review_cycles"."status" IN ('DRAFT', 'OPEN', 'CLOSED')),
	CONSTRAINT "ck_hr_review_cycle_name_len" CHECK (char_length("hr_review_cycles"."name") BETWEEN 1 AND 120),
	CONSTRAINT "ck_hr_review_cycle_period" CHECK ("hr_review_cycles"."period_end" >= "hr_review_cycles"."period_start")
);
--> statement-breakpoint
CREATE TABLE "hr_review_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"name" text NOT NULL,
	"sections" jsonb NOT NULL,
	"rating_scale" jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_review_template_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_review_template_name_len" CHECK (char_length("hr_review_templates"."name") BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "hr_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"cycle_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"template_id" uuid,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"self_sections" jsonb NOT NULL,
	"manager_sections" jsonb NOT NULL,
	"rating_scale" jsonb,
	"final_rating" integer,
	"submitted_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_review_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_review_status" CHECK ("hr_reviews"."status" IN ('DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'REVIEWED', 'CLOSED'))
);
--> statement-breakpoint
CREATE TABLE "hr_feedback_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"respondent_id" uuid NOT NULL,
	"is_anonymous" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'INVITED' NOT NULL,
	"response" jsonb,
	"submitted_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_feedback_request_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_feedback_request_status" CHECK ("hr_feedback_requests"."status" IN ('INVITED', 'SUBMITTED'))
);
--> statement-breakpoint
CREATE TABLE "hr_review_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"changed_field" text NOT NULL,
	"old_value" text,
	"new_value" text,
	"reason" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_review_revision_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_review_revision_changed_field_len" CHECK (char_length("hr_review_revisions"."changed_field") BETWEEN 1 AND 100),
	CONSTRAINT "ck_hr_review_revision_reason_len" CHECK (char_length("hr_review_revisions"."reason") BETWEEN 1 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "hr_goals" ADD CONSTRAINT "hr_goals_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_review_cycles" ADD CONSTRAINT "hr_review_cycles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_review_templates" ADD CONSTRAINT "hr_review_templates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_reviews" ADD CONSTRAINT "hr_reviews_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_feedback_requests" ADD CONSTRAINT "hr_feedback_requests_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_review_revisions" ADD CONSTRAINT "hr_review_revisions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_goal_org_employee" ON "hr_goals" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_goal_org_cycle" ON "hr_goals" USING btree ("org_id","cycle_id");--> statement-breakpoint
CREATE INDEX "ix_hr_goal_org_status" ON "hr_goals" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_review_cycle_org_status" ON "hr_review_cycles" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_review_cycle_org_template" ON "hr_review_cycles" USING btree ("org_id","template_id");--> statement-breakpoint
CREATE INDEX "ix_hr_review_template_org_cycle" ON "hr_review_templates" USING btree ("org_id","cycle_id");--> statement-breakpoint
CREATE INDEX "ix_hr_review_org_cycle" ON "hr_reviews" USING btree ("org_id","cycle_id");--> statement-breakpoint
CREATE INDEX "ix_hr_review_org_employee" ON "hr_reviews" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_review_org_status" ON "hr_reviews" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_feedback_request_org_review" ON "hr_feedback_requests" USING btree ("org_id","review_id");--> statement-breakpoint
CREATE INDEX "ix_hr_feedback_request_org_respondent" ON "hr_feedback_requests" USING btree ("org_id","respondent_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_review_revision_org_review" ON "hr_review_revisions" USING btree ("org_id","review_id");--> statement-breakpoint
