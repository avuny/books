ALTER TABLE "attachments" DROP CONSTRAINT "ck_attachment_target_type";--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "ck_attachment_target_type" CHECK ("attachments"."target_type" IN ('sales_invoice', 'vendor_bill', 'item', 'party', 'hr_expense_claim', 'hr_applicant', 'hr_certification'));--> statement-breakpoint
CREATE TABLE "hr_courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"description_en" text,
	"description_ar" text,
	"duration_minutes" integer NOT NULL,
	"provider_name" text,
	"mandatory" boolean DEFAULT false NOT NULL,
	"validity_months" integer,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_course_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_course_status" CHECK ("hr_courses"."status" IN ('ACTIVE', 'ARCHIVED')),
	CONSTRAINT "ck_hr_course_code_len" CHECK (char_length("hr_courses"."code") BETWEEN 1 AND 50),
	CONSTRAINT "ck_hr_course_name_en_len" CHECK (char_length("hr_courses"."name_en") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_course_name_ar_len" CHECK (char_length("hr_courses"."name_ar") BETWEEN 1 AND 200),
	CONSTRAINT "ck_hr_course_description_en_len" CHECK (char_length("hr_courses"."description_en") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_course_description_ar_len" CHECK (char_length("hr_courses"."description_ar") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_course_provider_name_len" CHECK (char_length("hr_courses"."provider_name") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_course_duration_minutes" CHECK ("hr_courses"."duration_minutes" BETWEEN 1 AND 100000),
	CONSTRAINT "ck_hr_course_validity_months" CHECK ("hr_courses"."validity_months" IS NULL OR "hr_courses"."validity_months" BETWEEN 1 AND 600)
);
--> statement-breakpoint
CREATE TABLE "hr_training_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"title_en" text,
	"title_ar" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"location" text,
	"capacity" integer NOT NULL,
	"trainer_employee_id" uuid,
	"trainer_name" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_training_session_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_training_session_status" CHECK ("hr_training_sessions"."status" IN ('DRAFT', 'SCHEDULED', 'COMPLETED', 'CANCELLED')),
	CONSTRAINT "ck_hr_training_session_title_en_len" CHECK (char_length("hr_training_sessions"."title_en") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_training_session_title_ar_len" CHECK (char_length("hr_training_sessions"."title_ar") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_training_session_location_len" CHECK (char_length("hr_training_sessions"."location") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_training_session_trainer_name_len" CHECK (char_length("hr_training_sessions"."trainer_name") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_training_session_capacity" CHECK ("hr_training_sessions"."capacity" BETWEEN 1 AND 100000),
	CONSTRAINT "ck_hr_training_session_period" CHECK ("hr_training_sessions"."ends_at" > "hr_training_sessions"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "hr_enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"status" text DEFAULT 'ENROLLED' NOT NULL,
	"result" text,
	"notes" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_enrollment_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_enrollment_status" CHECK ("hr_enrollments"."status" IN ('ENROLLED', 'ATTENDED', 'ABSENT', 'CANCELLED')),
	CONSTRAINT "ck_hr_enrollment_result" CHECK ("hr_enrollments"."result" IS NULL OR "hr_enrollments"."result" IN ('PASSED', 'FAILED')),
	CONSTRAINT "ck_hr_enrollment_result_attended" CHECK ("hr_enrollments"."result" IS NULL OR "hr_enrollments"."status" = 'ATTENDED'),
	CONSTRAINT "ck_hr_enrollment_notes_len" CHECK (char_length("hr_enrollments"."notes") BETWEEN 0 AND 2000)
);
--> statement-breakpoint
CREATE TABLE "hr_certifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"course_id" uuid,
	"name_en" text,
	"name_ar" text,
	"certificate_number" text,
	"issued_on" date NOT NULL,
	"expires_on" date,
	"revoked_at" timestamp with time zone,
	"revoked_reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_certification_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_certification_name_en_len" CHECK (char_length("hr_certifications"."name_en") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_certification_name_ar_len" CHECK (char_length("hr_certifications"."name_ar") BETWEEN 0 AND 200),
	CONSTRAINT "ck_hr_certification_number_len" CHECK (char_length("hr_certifications"."certificate_number") BETWEEN 0 AND 100),
	CONSTRAINT "ck_hr_certification_revoked_reason_len" CHECK (char_length("hr_certifications"."revoked_reason") BETWEEN 0 AND 2000),
	CONSTRAINT "ck_hr_certification_course_or_name" CHECK ("hr_certifications"."course_id" IS NOT NULL OR "hr_certifications"."name_en" IS NOT NULL OR "hr_certifications"."name_ar" IS NOT NULL),
	CONSTRAINT "ck_hr_certification_expiry" CHECK ("hr_certifications"."expires_on" IS NULL OR "hr_certifications"."expires_on" >= "hr_certifications"."issued_on"),
	CONSTRAINT "ck_hr_certification_revoked_reason" CHECK ("hr_certifications"."revoked_reason" IS NULL OR "hr_certifications"."revoked_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "hr_certification_reminders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"certification_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"lead_days" integer NOT NULL,
	"expires_on" date NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"notified_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_certification_reminder_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_certification_reminder_org_cert_lead_expiry" UNIQUE("org_id","certification_id","lead_days","expires_on"),
	CONSTRAINT "ck_hr_certification_reminder_status" CHECK ("hr_certification_reminders"."status" IN ('PENDING', 'SENT', 'CANCELLED')),
	CONSTRAINT "ck_hr_certification_reminder_lead_days" CHECK ("hr_certification_reminders"."lead_days" BETWEEN 0 AND 365)
);
--> statement-breakpoint
ALTER TABLE "hr_courses" ADD CONSTRAINT "hr_courses_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_training_sessions" ADD CONSTRAINT "hr_training_sessions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_enrollments" ADD CONSTRAINT "hr_enrollments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_certifications" ADD CONSTRAINT "hr_certifications_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_certification_reminders" ADD CONSTRAINT "hr_certification_reminders_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_hr_course_org_code" ON "hr_courses" USING btree ("org_id",lower("code"));--> statement-breakpoint
CREATE INDEX "ix_hr_course_org_status" ON "hr_courses" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_course_org_mandatory" ON "hr_courses" USING btree ("org_id","mandatory","status");--> statement-breakpoint
CREATE INDEX "ix_hr_training_session_org_course" ON "hr_training_sessions" USING btree ("org_id","course_id");--> statement-breakpoint
CREATE INDEX "ix_hr_training_session_org_status" ON "hr_training_sessions" USING btree ("org_id","status","starts_at");--> statement-breakpoint
CREATE INDEX "ix_hr_training_session_org_starts" ON "hr_training_sessions" USING btree ("org_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_hr_enrollment_org_session_employee_active" ON "hr_enrollments" USING btree ("org_id","session_id","employee_id") WHERE "hr_enrollments"."status" <> 'CANCELLED' and "hr_enrollments"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "ix_hr_enrollment_org_session" ON "hr_enrollments" USING btree ("org_id","session_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_enrollment_org_employee" ON "hr_enrollments" USING btree ("org_id","employee_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_org_employee" ON "hr_certifications" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_org_course" ON "hr_certifications" USING btree ("org_id","course_id");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_org_expires" ON "hr_certifications" USING btree ("org_id","expires_on");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_org_employee_course" ON "hr_certifications" USING btree ("org_id","employee_id","course_id");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_reminder_org_cert" ON "hr_certification_reminders" USING btree ("org_id","certification_id");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_reminder_org_employee" ON "hr_certification_reminders" USING btree ("org_id","employee_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_certification_reminder_org_status_expires" ON "hr_certification_reminders" USING btree ("org_id","status","expires_on");--> statement-breakpoint
