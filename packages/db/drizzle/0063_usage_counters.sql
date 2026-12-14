CREATE TABLE "organization_usage_counters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"key" text NOT NULL,
	"period" text DEFAULT '' NOT NULL,
	"used" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_usage_counters_key_chk" CHECK ("organization_usage_counters"."key" like 'limit.%'),
	CONSTRAINT "organization_usage_counters_used_chk" CHECK ("organization_usage_counters"."used" >= 0)
);
--> statement-breakpoint
ALTER TABLE "organization_usage_counters" ADD CONSTRAINT "organization_usage_counters_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_usage_counters_org_key_period_uidx" ON "organization_usage_counters" USING btree ("org_id","key","period");