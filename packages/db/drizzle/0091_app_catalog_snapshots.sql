CREATE TABLE "app_catalog_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" text NOT NULL,
	"module_count" integer NOT NULL,
	"widget_count" integer NOT NULL,
	"is_current" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_catalog_snapshot_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"key" text NOT NULL,
	"status" text NOT NULL,
	"entry" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app_catalog_snapshot_widgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_id" uuid NOT NULL,
	"key" text NOT NULL,
	"status" text NOT NULL,
	"entry" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app_catalog_snapshot_modules" ADD CONSTRAINT "app_catalog_snapshot_modules_snapshot_id_app_catalog_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."app_catalog_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_catalog_snapshot_widgets" ADD CONSTRAINT "app_catalog_snapshot_widgets_snapshot_id_app_catalog_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."app_catalog_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_catalog_snapshot_modules" ADD CONSTRAINT "app_catalog_snapshot_modules_status_chk" CHECK ("app_catalog_snapshot_modules"."status" in ('released', 'retired'));--> statement-breakpoint
ALTER TABLE "app_catalog_snapshot_widgets" ADD CONSTRAINT "app_catalog_snapshot_widgets_status_chk" CHECK ("app_catalog_snapshot_widgets"."status" in ('released', 'retired'));--> statement-breakpoint
CREATE UNIQUE INDEX "app_catalog_snapshots_version_uidx" ON "app_catalog_snapshots" USING btree ("version");--> statement-breakpoint
CREATE UNIQUE INDEX "app_catalog_snapshots_current_uidx" ON "app_catalog_snapshots" USING btree ("is_current") WHERE "app_catalog_snapshots"."is_current";--> statement-breakpoint
CREATE UNIQUE INDEX "app_catalog_snapshot_modules_key_uidx" ON "app_catalog_snapshot_modules" USING btree ("snapshot_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "app_catalog_snapshot_widgets_key_uidx" ON "app_catalog_snapshot_widgets" USING btree ("snapshot_id","key");
