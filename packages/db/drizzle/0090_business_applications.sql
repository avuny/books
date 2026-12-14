CREATE TABLE "business_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label_en" text NOT NULL,
	"label_ar" text NOT NULL,
	"description_en" text NOT NULL,
	"description_ar" text NOT NULL,
	"icon" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_business_applications_key" UNIQUE("key"),
	CONSTRAINT "ck_business_applications_status" CHECK ("business_applications"."status" IN ('active', 'archived', 'retired')),
	CONSTRAINT "ck_business_applications_key_format" CHECK ("business_applications"."key" ~ '^[a-z][a-z0-9-]*$')
);
--> statement-breakpoint
CREATE TABLE "business_application_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"version_number" integer,
	"publish_reason" text,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"last_validation_report" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_business_application_versions_number" UNIQUE("application_id","version_number"),
	CONSTRAINT "ck_business_application_versions_status" CHECK ("business_application_versions"."status" IN ('draft', 'published', 'retired')),
	CONSTRAINT "ck_ba_versions_number_when_published" CHECK ("business_application_versions"."status" = 'draft' OR "business_application_versions"."version_number" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "business_application_version_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_ba_version_modules_key" UNIQUE("version_id","module_key")
);
--> statement-breakpoint
CREATE TABLE "business_application_modes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"key" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_business_application_modes_key" UNIQUE("application_id","key"),
	CONSTRAINT "ck_business_application_modes_status" CHECK ("business_application_modes"."status" IN ('active', 'retired')),
	CONSTRAINT "ck_business_application_modes_key_format" CHECK ("business_application_modes"."key" ~ '^[a-z][a-z0-9-]*$')
);
--> statement-breakpoint
CREATE TABLE "business_application_version_modes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"mode_id" uuid NOT NULL,
	"label_en" text NOT NULL,
	"label_ar" text NOT NULL,
	"icon" text NOT NULL,
	"sort_order" integer NOT NULL,
	"layout" text DEFAULT 'standard' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_ba_version_modes_mode" UNIQUE("version_id","mode_id"),
	CONSTRAINT "ck_ba_version_modes_layout" CHECK ("business_application_version_modes"."layout" IN ('standard', 'pos'))
);
--> statement-breakpoint
CREATE TABLE "business_application_version_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_mode_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label_en" text NOT NULL,
	"label_ar" text NOT NULL,
	"icon" text NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_ba_version_sections_key" UNIQUE("version_mode_id","key"),
	CONSTRAINT "ck_ba_version_sections_key_format" CHECK ("business_application_version_sections"."key" ~ '^[a-z][a-z0-9-]*$')
);
--> statement-breakpoint
CREATE TABLE "business_application_version_module_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_section_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_ba_version_module_assignments" UNIQUE("version_section_id","module_key")
);
--> statement-breakpoint
CREATE TABLE "business_application_version_widget_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_mode_id" uuid NOT NULL,
	"widget_key" text NOT NULL,
	"size" text NOT NULL,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_ba_version_widget_assignments" UNIQUE("version_mode_id","widget_key")
);
--> statement-breakpoint
ALTER TABLE "business_applications" ADD CONSTRAINT "fk_business_applications_created_by" FOREIGN KEY ("created_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_versions" ADD CONSTRAINT "fk_ba_versions_application" FOREIGN KEY ("application_id") REFERENCES "public"."business_applications"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_versions" ADD CONSTRAINT "fk_ba_versions_published_by" FOREIGN KEY ("published_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_modules" ADD CONSTRAINT "fk_ba_version_modules_version" FOREIGN KEY ("version_id") REFERENCES "public"."business_application_versions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_modes" ADD CONSTRAINT "fk_ba_modes_application" FOREIGN KEY ("application_id") REFERENCES "public"."business_applications"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_modes" ADD CONSTRAINT "fk_ba_version_modes_version" FOREIGN KEY ("version_id") REFERENCES "public"."business_application_versions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_modes" ADD CONSTRAINT "fk_ba_version_modes_mode" FOREIGN KEY ("mode_id") REFERENCES "public"."business_application_modes"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_sections" ADD CONSTRAINT "fk_ba_version_sections_version_mode" FOREIGN KEY ("version_mode_id") REFERENCES "public"."business_application_version_modes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_module_assignments" ADD CONSTRAINT "fk_ba_version_module_assignments_section" FOREIGN KEY ("version_section_id") REFERENCES "public"."business_application_version_sections"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "business_application_version_widget_assignments" ADD CONSTRAINT "fk_ba_version_widget_assignments_mode" FOREIGN KEY ("version_mode_id") REFERENCES "public"."business_application_version_modes"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "business_applications_status_idx" ON "business_applications" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "business_application_versions_app_idx" ON "business_application_versions" USING btree ("application_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "ux_business_application_versions_draft" ON "business_application_versions" USING btree ("application_id") WHERE "business_application_versions"."status" = 'draft';
--> statement-breakpoint
CREATE INDEX "business_application_version_modules_version_idx" ON "business_application_version_modules" USING btree ("version_id");
--> statement-breakpoint
CREATE INDEX "business_application_modes_app_idx" ON "business_application_modes" USING btree ("application_id");
--> statement-breakpoint
CREATE INDEX "business_application_version_modes_version_idx" ON "business_application_version_modes" USING btree ("version_id");
--> statement-breakpoint
CREATE INDEX "ba_version_sections_version_mode_idx" ON "business_application_version_sections" USING btree ("version_mode_id");
--> statement-breakpoint
CREATE INDEX "ba_version_module_assignments_section_idx" ON "business_application_version_module_assignments" USING btree ("version_section_id");
--> statement-breakpoint
CREATE INDEX "ba_version_widget_assignments_mode_idx" ON "business_application_version_widget_assignments" USING btree ("version_mode_id");