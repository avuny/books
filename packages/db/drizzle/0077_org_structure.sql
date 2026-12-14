CREATE TABLE "hr_departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"parent_id" uuid,
	"head_employee_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_department_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_department_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_department_status" CHECK ("hr_departments"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_department_code_len" CHECK (char_length("hr_departments"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_department_name_en_len" CHECK (char_length("hr_departments"."name_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_department_name_ar_len" CHECK (char_length("hr_departments"."name_ar") BETWEEN 1 AND 150)
);
--> statement-breakpoint
CREATE TABLE "hr_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"department_id" uuid,
	"grade_id" uuid,
	"headcount_planned" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_position_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_position_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_position_status" CHECK ("hr_positions"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_position_code_len" CHECK (char_length("hr_positions"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_position_title_en_len" CHECK (char_length("hr_positions"."title_en") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_position_title_ar_len" CHECK (char_length("hr_positions"."title_ar") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_position_headcount_planned" CHECK ("hr_positions"."headcount_planned" IS NULL OR "hr_positions"."headcount_planned" >= 0)
);
--> statement-breakpoint
CREATE TABLE "hr_branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_branch_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_branch_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_branch_status" CHECK ("hr_branches"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_branch_code_len" CHECK (char_length("hr_branches"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_branch_name_len" CHECK (char_length("hr_branches"."name") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_branch_address_len" CHECK (char_length("hr_branches"."address") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "hr_grades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"name" text NOT NULL,
	"rank" integer NOT NULL,
	"salary_band_min" bigint,
	"salary_band_max" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "ux_hr_grade_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_hr_grade_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_hr_grade_status" CHECK ("hr_grades"."status" IN ('ACTIVE', 'INACTIVE')),
	CONSTRAINT "ck_hr_grade_code_len" CHECK (char_length("hr_grades"."code") BETWEEN 1 AND 32),
	CONSTRAINT "ck_hr_grade_name_len" CHECK (char_length("hr_grades"."name") BETWEEN 1 AND 150),
	CONSTRAINT "ck_hr_grade_rank" CHECK ("hr_grades"."rank" >= 1),
	CONSTRAINT "ck_hr_grade_salary_band_min" CHECK ("hr_grades"."salary_band_min" IS NULL OR "hr_grades"."salary_band_min" >= 0),
	CONSTRAINT "ck_hr_grade_salary_band_max" CHECK ("hr_grades"."salary_band_max" IS NULL OR "hr_grades"."salary_band_max" >= 0),
	CONSTRAINT "ck_hr_grade_salary_band_order" CHECK ("hr_grades"."salary_band_min" IS NULL OR "hr_grades"."salary_band_max" IS NULL OR "hr_grades"."salary_band_min" <= "hr_grades"."salary_band_max")
);
--> statement-breakpoint
ALTER TABLE "hr_departments" ADD CONSTRAINT "hr_departments_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_positions" ADD CONSTRAINT "hr_positions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_branches" ADD CONSTRAINT "hr_branches_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_grades" ADD CONSTRAINT "hr_grades_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_hr_department_org_status" ON "hr_departments" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_department_org_created" ON "hr_departments" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_department_org_parent" ON "hr_departments" USING btree ("org_id","parent_id");--> statement-breakpoint
CREATE INDEX "ix_hr_position_org_status" ON "hr_positions" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_position_org_created" ON "hr_positions" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_position_org_department" ON "hr_positions" USING btree ("org_id","department_id");--> statement-breakpoint
CREATE INDEX "ix_hr_position_org_grade" ON "hr_positions" USING btree ("org_id","grade_id");--> statement-breakpoint
CREATE INDEX "ix_hr_branch_org_status" ON "hr_branches" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_branch_org_created" ON "hr_branches" USING btree ("org_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_hr_grade_org_status" ON "hr_grades" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_grade_org_created" ON "hr_grades" USING btree ("org_id","created_at");
