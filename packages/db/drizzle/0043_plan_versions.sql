CREATE TABLE "plan_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"reason" text,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_versions_status_chk" CHECK ("plan_versions"."status" in ('draft', 'published', 'superseded')),
	CONSTRAINT "plan_versions_version_chk" CHECK ("plan_versions"."version" >= 1),
	CONSTRAINT "plan_versions_published_chk" CHECK (("plan_versions"."status" = 'draft') or "plan_versions"."published_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_published_by_platform_admins_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_versions_plan_version_uidx" ON "plan_versions" USING btree ("plan_id","version");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_versions_one_published_uidx" ON "plan_versions" USING btree ("plan_id") WHERE "plan_versions"."status" = 'published';--> statement-breakpoint
CREATE UNIQUE INDEX "plan_versions_one_draft_uidx" ON "plan_versions" USING btree ("plan_id") WHERE "plan_versions"."status" = 'draft';--> statement-breakpoint
-- Every existing plan becomes version 1, published. Its entitlements, prices and subscriptions move onto it.
INSERT INTO "plan_versions" ("plan_id", "version", "status", "reason", "published_at")
SELECT "id", 1, 'published', 'Initial version (migration 0043)', now() FROM "plans";--> statement-breakpoint
ALTER TABLE "plan_entitlements" ADD COLUMN "plan_version_id" uuid;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD COLUMN "plan_version_id" uuid;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "plan_version_id" uuid;--> statement-breakpoint
UPDATE "plan_entitlements" e SET "plan_version_id" = v."id" FROM "plan_versions" v WHERE v."plan_id" = e."plan_id" AND v."version" = 1;--> statement-breakpoint
UPDATE "plan_prices" p SET "plan_version_id" = v."id" FROM "plan_versions" v WHERE v."plan_id" = p."plan_id" AND v."version" = 1;--> statement-breakpoint
UPDATE "subscriptions" s SET "plan_version_id" = v."id" FROM "plan_versions" v WHERE v."plan_id" = s."plan_id" AND v."version" = 1;--> statement-breakpoint
ALTER TABLE "plan_entitlements" ALTER COLUMN "plan_version_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_prices" ALTER COLUMN "plan_version_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_entitlements" DROP CONSTRAINT "plan_entitlements_plan_id_plans_id_fk";--> statement-breakpoint
ALTER TABLE "plan_prices" DROP CONSTRAINT "plan_prices_plan_id_plans_id_fk";--> statement-breakpoint
DROP INDEX "plan_entitlements_plan_key_uidx";--> statement-breakpoint
DROP INDEX "plan_prices_plan_currency_interval_uidx";--> statement-breakpoint
DROP INDEX "plan_prices_plan_idx";--> statement-breakpoint
ALTER TABLE "plan_entitlements" DROP COLUMN "plan_id";--> statement-breakpoint
ALTER TABLE "plan_prices" DROP COLUMN "plan_id";--> statement-breakpoint
ALTER TABLE "plan_entitlements" ADD CONSTRAINT "plan_entitlements_plan_version_id_plan_versions_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD CONSTRAINT "plan_prices_plan_version_id_plan_versions_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_version_id_plan_versions_id_fk" FOREIGN KEY ("plan_version_id") REFERENCES "public"."plan_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_entitlements_version_key_uidx" ON "plan_entitlements" USING btree ("plan_version_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_prices_version_currency_interval_uidx" ON "plan_prices" USING btree ("plan_version_id","currency","interval");--> statement-breakpoint
CREATE INDEX "plan_prices_version_idx" ON "plan_prices" USING btree ("plan_version_id");--> statement-breakpoint
CREATE INDEX "subscriptions_plan_version_idx" ON "subscriptions" USING btree ("plan_version_id");
