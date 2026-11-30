CREATE TABLE "payment_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"environment" text DEFAULT 'test' NOT NULL,
	"is_enabled" boolean DEFAULT false NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"countries" text[] DEFAULT '{}'::text[] NOT NULL,
	"currencies" text[] DEFAULT '{}'::text[] NOT NULL,
	"secret_ref" text,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_providers_code_chk" CHECK ("payment_providers"."code" ~ '^[a-z][a-z0-9_]{1,31}$'),
	CONSTRAINT "payment_providers_name_chk" CHECK (char_length("payment_providers"."name") BETWEEN 1 AND 80),
	CONSTRAINT "payment_providers_env_chk" CHECK ("payment_providers"."environment" in ('test', 'live')),
	CONSTRAINT "payment_providers_secret_ref_chk" CHECK ("payment_providers"."secret_ref" is null or char_length("payment_providers"."secret_ref") BETWEEN 1 AND 80)
);
--> statement-breakpoint
CREATE TABLE "plan_price_provider_refs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_price_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"ref" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_price_provider_refs_ref_chk" CHECK (char_length("plan_price_provider_refs"."ref") BETWEEN 1 AND 200)
);
--> statement-breakpoint
ALTER TABLE "payment_providers" ADD CONSTRAINT "payment_providers_updated_by_platform_admins_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_price_provider_refs" ADD CONSTRAINT "plan_price_provider_refs_plan_price_id_plan_prices_id_fk" FOREIGN KEY ("plan_price_id") REFERENCES "public"."plan_prices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "payment_providers_code_env_uidx" ON "payment_providers" USING btree ("code","environment");--> statement-breakpoint
CREATE INDEX "payment_providers_sort_idx" ON "payment_providers" USING btree ("sort");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_price_provider_refs_uidx" ON "plan_price_provider_refs" USING btree ("plan_price_id","provider");