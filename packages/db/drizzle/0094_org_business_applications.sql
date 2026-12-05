ALTER TABLE "business_application_versions" ADD CONSTRAINT "ux_business_application_versions_app_id" UNIQUE("application_id","id");--> statement-breakpoint
CREATE TABLE "organization_business_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"pinned_version_id" uuid NOT NULL,
	"previous_pinned_version_id" uuid,
	"status" text DEFAULT 'active' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'admin' NOT NULL,
	"assigned_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_org_business_applications_org_app" UNIQUE("organization_id","application_id"),
	CONSTRAINT "ck_org_business_applications_status" CHECK ("organization_business_applications"."status" IN ('active', 'removed')),
	CONSTRAINT "ck_org_business_applications_source" CHECK ("organization_business_applications"."source" IN ('admin', 'backfill')),
	CONSTRAINT "ck_org_business_applications_primary_active" CHECK (NOT "organization_business_applications"."is_primary" OR "organization_business_applications"."status" = 'active')
);--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "organization_business_applications_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "organization_business_applications_application_id_business_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."business_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "organization_business_applications_assigned_by_platform_admins_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "fk_org_business_applications_pin_same_app" FOREIGN KEY ("application_id","pinned_version_id") REFERENCES "public"."business_application_versions"("application_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "fk_org_business_applications_prev_pin_same_app" FOREIGN KEY ("application_id","previous_pinned_version_id") REFERENCES "public"."business_application_versions"("application_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "org_business_applications_app_idx" ON "organization_business_applications" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "org_business_applications_pin_idx" ON "organization_business_applications" USING btree ("pinned_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_org_business_applications_primary" ON "organization_business_applications" USING btree ("organization_id") WHERE "organization_business_applications"."is_primary" AND "organization_business_applications"."status" = 'active';
