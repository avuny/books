CREATE TABLE "hr_shifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"break_minutes" integer DEFAULT 0 NOT NULL,
	"grace_minutes" integer DEFAULT 0 NOT NULL,
	"crosses_midnight" boolean DEFAULT false NOT NULL,
	"weekly_off_days" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_shift_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_shift_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_shift_status" CHECK ("hr_shifts"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_shift_code_len" CHECK (char_length("hr_shifts"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_shift_name_en_len" CHECK (char_length("hr_shifts"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_shift_name_ar_len" CHECK (char_length("hr_shifts"."name_ar") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_shift_break_minutes" CHECK ("hr_shifts"."break_minutes" >= 0 AND "hr_shifts"."break_minutes" <= 1440),
	CONSTRAINT "ck_hr_shift_grace_minutes" CHECK ("hr_shifts"."grace_minutes" >= 0 AND "hr_shifts"."grace_minutes" <= 1440)
);
--> statement-breakpoint
CREATE TABLE "hr_shift_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"shift_id" uuid NOT NULL,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_shift_assignment_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "hr_attendance_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"check_in_at" timestamp with time zone NOT NULL,
	"check_out_at" timestamp with time zone,
	"source" text DEFAULT 'WEB' NOT NULL,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"shift_id" uuid,
	"late_minutes" integer,
	"early_minutes" integer,
	"worked_minutes" integer,
	"overtime_minutes" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_attendance_record_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_attendance_record_status" CHECK ("hr_attendance_records"."status" IN ('OPEN', 'CLOSED', 'CORRECTED')),
	CONSTRAINT "ck_hr_attendance_record_source" CHECK ("hr_attendance_records"."source" IN ('WEB', 'MOBILE', 'MANUAL', 'IMPORT')),
	CONSTRAINT "ck_hr_attendance_record_late_minutes" CHECK ("hr_attendance_records"."late_minutes" IS NULL OR "hr_attendance_records"."late_minutes" >= 0),
	CONSTRAINT "ck_hr_attendance_record_early_minutes" CHECK ("hr_attendance_records"."early_minutes" IS NULL OR "hr_attendance_records"."early_minutes" >= 0),
	CONSTRAINT "ck_hr_attendance_record_worked_minutes" CHECK ("hr_attendance_records"."worked_minutes" IS NULL OR "hr_attendance_records"."worked_minutes" >= 0),
	CONSTRAINT "ck_hr_attendance_record_overtime_minutes" CHECK ("hr_attendance_records"."overtime_minutes" IS NULL OR "hr_attendance_records"."overtime_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_attendance_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"reason" text NOT NULL,
	"proposed_check_in_at" timestamp with time zone,
	"proposed_check_out_at" timestamp with time zone,
	"proposed_work_date" date,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_attendance_correction_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_attendance_correction_status" CHECK ("hr_attendance_corrections"."status" IN ('PENDING', 'APPROVED', 'REJECTED')),
	CONSTRAINT "ck_hr_attendance_correction_reason_len" CHECK (char_length("hr_attendance_corrections"."reason") BETWEEN 1 AND 500),
	CONSTRAINT "ck_hr_attendance_correction_decision_note_len" CHECK (char_length("hr_attendance_corrections"."decision_note") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_holiday_calendars" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"branch_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_holiday_calendar_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_holiday_calendar_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_holiday_calendar_status" CHECK ("hr_holiday_calendars"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_holiday_calendar_code_len" CHECK (char_length("hr_holiday_calendars"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_holiday_calendar_name_en_len" CHECK (char_length("hr_holiday_calendars"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_holiday_calendar_name_ar_len" CHECK (char_length("hr_holiday_calendars"."name_ar") BETWEEN 1 AND 150)
);
--> statement-breakpoint
CREATE TABLE "hr_holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"calendar_id" uuid NOT NULL,
	"date" date NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"paid" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_holiday_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_holiday_org_calendar_date" UNIQUE("org_id","calendar_id","date"),
	CONSTRAINT "ck_hr_holiday_name_en_len" CHECK (char_length("hr_holidays"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_holiday_name_ar_len" CHECK (char_length("hr_holidays"."name_ar") BETWEEN 1 AND 150)
);
--> statement-breakpoint
CREATE TABLE "hr_overtime_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"day_type" text NOT NULL,
	"multiplier" numeric(10, 4) NOT NULL,
	"daily_cap_minutes" integer,
	"monthly_cap_minutes" integer,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_overtime_rule_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_overtime_rule_day_type" CHECK ("hr_overtime_rules"."day_type" IN ('WORKDAY', 'WEEKLY_OFF', 'HOLIDAY')),
	CONSTRAINT "ck_hr_overtime_rule_multiplier" CHECK ("hr_overtime_rules"."multiplier" > 0),
	CONSTRAINT "ck_hr_overtime_rule_daily_cap_minutes" CHECK ("hr_overtime_rules"."daily_cap_minutes" IS NULL OR "hr_overtime_rules"."daily_cap_minutes" >= 0),
	CONSTRAINT "ck_hr_overtime_rule_monthly_cap_minutes" CHECK ("hr_overtime_rules"."monthly_cap_minutes" IS NULL OR "hr_overtime_rules"."monthly_cap_minutes" >= 0)
);
--> statement-breakpoint
ALTER TABLE "hr_shifts" ADD CONSTRAINT "hr_shifts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_shift_assignments" ADD CONSTRAINT "hr_shift_assignments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_attendance_records" ADD CONSTRAINT "hr_attendance_records_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_attendance_corrections" ADD CONSTRAINT "hr_attendance_corrections_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_holiday_calendars" ADD CONSTRAINT "hr_holiday_calendars_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_holidays" ADD CONSTRAINT "hr_holidays_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_overtime_rules" ADD CONSTRAINT "hr_overtime_rules_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_shift_org_status" ON "hr_shifts" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_shift_org_created" ON "hr_shifts" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_shift_assignment_org_employee_effective" ON "hr_shift_assignments" USING btree ("org_id","employee_id","effective_from");--> statement-breakpoint
CREATE INDEX "ix_hr_shift_assignment_org_shift" ON "hr_shift_assignments" USING btree ("org_id","shift_id");--> statement-breakpoint
CREATE INDEX "ix_hr_shift_assignment_org_created" ON "hr_shift_assignments" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_record_org_status" ON "hr_attendance_records" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_record_org_employee_date" ON "hr_attendance_records" USING btree ("org_id","employee_id","work_date");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_record_org_created" ON "hr_attendance_records" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_correction_org_status" ON "hr_attendance_corrections" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_correction_org_record" ON "hr_attendance_corrections" USING btree ("org_id","record_id");--> statement-breakpoint
CREATE INDEX "ix_hr_attendance_correction_org_created" ON "hr_attendance_corrections" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_calendar_org_status" ON "hr_holiday_calendars" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_calendar_org_branch" ON "hr_holiday_calendars" USING btree ("org_id","branch_id");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_calendar_org_created" ON "hr_holiday_calendars" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_org_calendar" ON "hr_holidays" USING btree ("org_id","calendar_id");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_org_date" ON "hr_holidays" USING btree ("org_id","date");--> statement-breakpoint
CREATE INDEX "ix_hr_holiday_org_created" ON "hr_holidays" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_overtime_rule_org_day_type_effective" ON "hr_overtime_rules" USING btree ("org_id","day_type","effective_from");--> statement-breakpoint
CREATE INDEX "ix_hr_overtime_rule_org_created" ON "hr_overtime_rules" USING btree ("org_id","created_at");
