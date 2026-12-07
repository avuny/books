CREATE TABLE "site_content_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_content_versions_status_chk" CHECK ("site_content_versions"."status" in ('draft', 'published', 'archived')),
	CONSTRAINT "site_content_versions_published_fields_chk" CHECK ("site_content_versions"."status" <> 'published' or ("site_content_versions"."published_at" is not null and "site_content_versions"."published_by" is not null)),
	CONSTRAINT "site_content_versions_hash_chk" CHECK (length("site_content_versions"."content_hash") = 64)
);
--> statement-breakpoint
CREATE TABLE "site_matrix_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"catalog_key" text NOT NULL,
	"group" text NOT NULL,
	"position" integer NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_matrix_rows_position_chk" CHECK ("site_matrix_rows"."position" >= 0),
	CONSTRAINT "site_matrix_rows_key_format_chk" CHECK ("site_matrix_rows"."catalog_key" ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$'),
	CONSTRAINT "site_matrix_rows_group_format_chk" CHECK ("site_matrix_rows"."group" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
CREATE TABLE "site_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"r2_key" text NOT NULL,
	"mime" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" integer NOT NULL,
	"alt" jsonb,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_media_mime_chk" CHECK ("site_media"."mime" in ('image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/svg+xml')),
	CONSTRAINT "site_media_width_chk" CHECK ("site_media"."width" > 0),
	CONSTRAINT "site_media_height_chk" CHECK ("site_media"."height" > 0),
	CONSTRAINT "site_media_bytes_chk" CHECK ("site_media"."bytes" > 0)
);
--> statement-breakpoint
CREATE TABLE "site_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"page_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"type" text NOT NULL,
	"data" jsonb NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_blocks_position_chk" CHECK ("site_blocks"."position" >= 0),
	CONSTRAINT "site_blocks_type_format_chk" CHECK ("site_blocks"."type" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
CREATE TABLE "site_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"slug" jsonb NOT NULL,
	"seo" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_pages_key_format_chk" CHECK ("site_pages"."key" ~ '^[a-z][a-z0-9-]*$'),
	CONSTRAINT "site_pages_status_chk" CHECK ("site_pages"."status" in ('draft', 'published', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_settings_key_format_chk" CHECK ("site_settings"."key" ~ '^[a-z][a-z0-9_]*$')
);
--> statement-breakpoint
CREATE TABLE "plan_marketing" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_version_id" uuid NOT NULL,
	"tagline" jsonb,
	"badge" jsonb,
	"is_highlighted" boolean DEFAULT false NOT NULL,
	"cta_label" jsonb,
	"cta_target" text,
	"bullets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_marketing_cta_target_chk" CHECK ("plan_marketing"."cta_target" is null or length("plan_marketing"."cta_target") > 0),
	CONSTRAINT "plan_marketing_bullets_is_array_chk" CHECK (jsonb_typeof("plan_marketing"."bullets") = 'array'),
	CONSTRAINT "plan_marketing_bullets_size_chk" CHECK (jsonb_array_length("plan_marketing"."bullets") <= 12)
);
--> statement-breakpoint
ALTER TABLE "site_content_versions" ADD CONSTRAINT "site_content_versions_published_by_platform_admins_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_media" ADD CONSTRAINT "site_media_created_by_platform_admins_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "site_blocks" ADD CONSTRAINT "site_blocks_page_id_site_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."site_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_marketing" ADD CONSTRAINT "plan_marketing_plan_version_id_plan_versions_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "site_content_versions_one_published_uidx" ON "site_content_versions" USING btree ("status") WHERE "site_content_versions"."status" = 'published';--> statement-breakpoint
CREATE UNIQUE INDEX "site_content_versions_one_draft_uidx" ON "site_content_versions" USING btree ("status") WHERE "site_content_versions"."status" = 'draft';--> statement-breakpoint
CREATE INDEX "site_content_versions_hash_idx" ON "site_content_versions" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "site_content_versions_published_at_idx" ON "site_content_versions" USING btree ("published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "site_matrix_rows_catalog_key_uidx" ON "site_matrix_rows" USING btree ("catalog_key");--> statement-breakpoint
CREATE INDEX "site_matrix_rows_group_position_idx" ON "site_matrix_rows" USING btree ("group","position");--> statement-breakpoint
CREATE UNIQUE INDEX "site_media_r2_key_uidx" ON "site_media" USING btree ("r2_key");--> statement-breakpoint
CREATE INDEX "site_media_created_at_idx" ON "site_media" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "site_blocks_page_position_uidx" ON "site_blocks" USING btree ("page_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "site_pages_key_uidx" ON "site_pages" USING btree ("key");--> statement-breakpoint
CREATE INDEX "site_pages_status_idx" ON "site_pages" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "site_settings_key_uidx" ON "site_settings" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_marketing_plan_version_uidx" ON "plan_marketing" USING btree ("plan_version_id");