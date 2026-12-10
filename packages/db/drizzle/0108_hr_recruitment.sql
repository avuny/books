ALTER TABLE "attachments" DROP CONSTRAINT "ck_attachment_target_type";--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "ck_attachment_target_type" CHECK ("attachments"."target_type" IN ('sales_invoice', 'vendor_bill', 'item', 'party', 'hr_expense_claim', 'hr_applicant'));--> statement-breakpoint
CREATE TABLE "hr_applicants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"full_name" text,
	"email" text,
	"phone" text,
	"source" text,
	"consent_given" boolean DEFAULT false NOT NULL,
	"consent_given_at" timestamp with time zone,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_applicant_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_applicant_status" CHECK ("hr_applicants"."status" IN ('ACTIVE', 'WITHDRAWN')),
	CONSTRAINT "ck_hr_applicant_source" CHECK ("hr_applicants"."source" IN ('REFERRAL', 'WEBSITE', 'JOB_BOARD', 'AGENCY', 'WALK_IN', 'OTHER')),
	CONSTRAINT "ck_hr_applicant_full_name_len" CHECK (char_length("hr_applicants"."full_name") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_applicant_email_len" CHECK (char_length("hr_applicants"."email") BETWEEN 0 AND 254),
	CONSTRAINT "ck_hr_applicant_phone_len" CHECK (char_length("hr_applicants"."phone") BETWEEN 0 AND 32)
);
--> statement-breakpoint
CREATE TABLE "hr_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"applicant_id" uuid NOT NULL,
	"opening_id" uuid NOT NULL,
	"stage" text DEFAULT 'APPLIED' NOT NULL,
	"rejection_reason" text,
	"employee_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_application_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_application_stage" CHECK ("hr_applications"."stage" IN ('APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED', 'REJECTED')),
	CONSTRAINT "ck_hr_application_rejection_reason_required" CHECK ("hr_applications"."stage" <> 'REJECTED' OR "hr_applications"."rejection_reason" IS NOT NULL),
	CONSTRAINT "ck_hr_application_rejection_reason_len" CHECK (char_length("hr_applications"."rejection_reason") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_interview_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"interview_id" uuid NOT NULL,
	"interviewer_id" uuid NOT NULL,
	"score" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_interview_feedback_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_interview_feedback_org_interview_interviewer" UNIQUE("org_id","interview_id","interviewer_id"),
	CONSTRAINT "ck_hr_interview_feedback_score" CHECK ("hr_interview_feedback"."score" BETWEEN 1 AND 5),
	CONSTRAINT "ck_hr_interview_feedback_notes_len" CHECK (char_length("hr_interview_feedback"."notes") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "hr_interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"interviewers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_interview_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "hr_job_openings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"position_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"headcount" integer,
	"description_en" text,
	"description_ar" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_job_opening_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_job_opening_status" CHECK ("hr_job_openings"."status" IN ('DRAFT', 'OPEN', 'ON_HOLD', 'FILLED', 'CLOSED')),
	CONSTRAINT "ck_hr_job_opening_description_en_len" CHECK (char_length("hr_job_openings"."description_en") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_job_opening_description_ar_len" CHECK (char_length("hr_job_openings"."description_ar") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "hr_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"salary_amount" bigint,
	"salary_currency" char(3),
	"start_date" date,
	"terms_note" text,
	"expires_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_offer_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_offer_status" CHECK ("hr_offers"."status" IN ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED')),
	CONSTRAINT "ck_hr_offer_salary_currency" CHECK ("hr_offers"."salary_currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ck_hr_offer_terms_note_len" CHECK (char_length("hr_offers"."terms_note") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
ALTER TABLE "hr_applicants" ADD CONSTRAINT "hr_applicants_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_applications" ADD CONSTRAINT "hr_applications_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_interview_feedback" ADD CONSTRAINT "hr_interview_feedback_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_interviews" ADD CONSTRAINT "hr_interviews_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_job_openings" ADD CONSTRAINT "hr_job_openings_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_offers" ADD CONSTRAINT "hr_offers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_applicant_org_email" ON "hr_applicants" USING btree ("org_id","email");--> statement-breakpoint
CREATE INDEX "ix_hr_applicant_org_phone" ON "hr_applicants" USING btree ("org_id","phone");--> statement-breakpoint
CREATE INDEX "ix_hr_applicant_org_status" ON "hr_applicants" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_applicant_org_created" ON "hr_applicants" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_application_org_opening" ON "hr_applications" USING btree ("org_id","opening_id");--> statement-breakpoint
CREATE INDEX "ix_hr_application_org_applicant" ON "hr_applications" USING btree ("org_id","applicant_id");--> statement-breakpoint
CREATE INDEX "ix_hr_application_org_stage" ON "hr_applications" USING btree ("org_id","stage");--> statement-breakpoint
CREATE INDEX "ix_hr_application_org_created" ON "hr_applications" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_interview_feedback_org_interview" ON "hr_interview_feedback" USING btree ("org_id","interview_id");--> statement-breakpoint
CREATE INDEX "ix_hr_interview_org_application" ON "hr_interviews" USING btree ("org_id","application_id");--> statement-breakpoint
CREATE INDEX "ix_hr_interview_org_scheduled" ON "hr_interviews" USING btree ("org_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "ix_hr_job_opening_org_status" ON "hr_job_openings" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_job_opening_org_position" ON "hr_job_openings" USING btree ("org_id","position_id");--> statement-breakpoint
CREATE INDEX "ix_hr_job_opening_org_created" ON "hr_job_openings" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_offer_org_application" ON "hr_offers" USING btree ("org_id","application_id");--> statement-breakpoint
CREATE INDEX "ix_hr_offer_org_status" ON "hr_offers" USING btree ("org_id","status");
