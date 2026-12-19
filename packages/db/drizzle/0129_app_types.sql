-- #1772: app types, the category above a business application.
--
-- Additive only: one new table and two nullable columns. Nothing is renamed, no existing row changes meaning and no
-- backfill runs here. Null on either column means "not classified yet", which is the honest value for every existing
-- organisation and for the seeded application until the seed classifies it: the type grants nothing, so no row's
-- entitlement or navigation depends on it.
--
-- The identity column is `key`, not `code`, to match `business_applications.key`: the same idea one layer up should
-- have the same name, and two names for one concept is a rename waiting to happen. The format check mirrors
-- APP_TYPE_KEY_PATTERN in @avuny/contracts/platform-admin.
CREATE TABLE "app_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name_en" text NOT NULL,
	"name_ar" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_app_types_key" UNIQUE("key"),
	CONSTRAINT "ck_app_types_key_format" CHECK ("app_types"."key" ~ '^[a-z][a-z0-9-]*$')
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "app_type_id" uuid;--> statement-breakpoint
ALTER TABLE "business_applications" ADD COLUMN "app_type_id" uuid;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_app_type_id_app_types_id_fk" FOREIGN KEY ("app_type_id") REFERENCES "public"."app_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_applications" ADD CONSTRAINT "business_applications_app_type_id_app_types_id_fk" FOREIGN KEY ("app_type_id") REFERENCES "public"."app_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_org_app_type" ON "organizations" USING btree ("app_type_id");--> statement-breakpoint
CREATE INDEX "business_applications_app_type_idx" ON "business_applications" USING btree ("app_type_id");