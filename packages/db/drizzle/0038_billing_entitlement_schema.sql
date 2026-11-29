CREATE TYPE "public"."billing_interval" AS ENUM('monthly', 'yearly', 'one_time');--> statement-breakpoint
CREATE TYPE "public"."entitlement_kind" AS ENUM('module', 'feature', 'limit');--> statement-breakpoint
CREATE TYPE "public"."organization_access_state" AS ENUM('full', 'grace', 'restricted', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('created', 'trialing', 'active', 'past_due', 'canceling', 'canceled', 'expired');--> statement-breakpoint
CREATE TABLE "addon_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"addon_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"interval" "billing_interval" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"provider_price_ref" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addon_prices_currency_chk" CHECK ("addon_prices"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "addon_prices_amount_chk" CHECK ("addon_prices"."amount_minor" >= 0),
	CONSTRAINT "addon_prices_interval_chk" CHECK ("addon_prices"."interval" <> 'one_time'),
	CONSTRAINT "addon_prices_provider_ref_chk" CHECK ("addon_prices"."provider_price_ref" is null or char_length("addon_prices"."provider_price_ref") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE "addons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"kind" "entitlement_kind" NOT NULL,
	"key" text NOT NULL,
	"increment" integer DEFAULT 1 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "addons_code_chk" CHECK ("addons"."code" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "addons_code_len_chk" CHECK (char_length("addons"."code") BETWEEN 1 AND 50),
	CONSTRAINT "addons_name_chk" CHECK (char_length("addons"."name") BETWEEN 1 AND 100 and "addons"."name" = btrim("addons"."name")),
	CONSTRAINT "addons_key_prefix_chk" CHECK ("addons"."key" like "addons"."kind"::text || '.%'),
	CONSTRAINT "addons_increment_chk" CHECK ("addons"."increment" >= 1)
);
--> statement-breakpoint
CREATE TABLE "plan_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" "entitlement_kind" NOT NULL,
	"value" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_entitlements_key_prefix_chk" CHECK ("plan_entitlements"."key" like "plan_entitlements"."kind"::text || '.%'),
	CONSTRAINT "plan_entitlements_value_chk" CHECK (jsonb_typeof("plan_entitlements"."value") in ('boolean', 'string', 'number'))
);
--> statement-breakpoint
CREATE TABLE "plan_prices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"currency" char(3) NOT NULL,
	"interval" "billing_interval" NOT NULL,
	"amount_minor" bigint NOT NULL,
	"provider_price_ref" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plan_prices_currency_chk" CHECK ("plan_prices"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "plan_prices_amount_chk" CHECK ("plan_prices"."amount_minor" >= 0),
	CONSTRAINT "plan_prices_provider_ref_chk" CHECK ("plan_prices"."provider_price_ref" is null or char_length("plan_prices"."provider_price_ref") BETWEEN 1 AND 200)
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"tier" integer DEFAULT 0 NOT NULL,
	"is_public" boolean DEFAULT true NOT NULL,
	"is_purchasable" boolean DEFAULT true NOT NULL,
	"trial_days" integer DEFAULT 0 NOT NULL,
	"sort" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plans_code_chk" CHECK ("plans"."code" ~ '^[a-z][a-z0-9_]*$'),
	CONSTRAINT "plans_code_len_chk" CHECK (char_length("plans"."code") BETWEEN 1 AND 50),
	CONSTRAINT "plans_name_chk" CHECK (char_length("plans"."name") BETWEEN 1 AND 100 and "plans"."name" = btrim("plans"."name")),
	CONSTRAINT "plans_tier_chk" CHECK ("plans"."tier" >= 0),
	CONSTRAINT "plans_trial_days_chk" CHECK ("plans"."trial_days" >= 0),
	CONSTRAINT "plans_public_purchasable_chk" CHECK ("plans"."is_purchasable" = false or "plans"."is_public" = true)
);
--> statement-breakpoint
CREATE TABLE "organization_entitlement_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"key" text NOT NULL,
	"kind" "entitlement_kind" NOT NULL,
	"value" jsonb NOT NULL,
	"reason" text NOT NULL,
	"granted_by" uuid,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_entitlement_overrides_key_prefix_chk" CHECK ("organization_entitlement_overrides"."key" like "organization_entitlement_overrides"."kind"::text || '.%'),
	CONSTRAINT "organization_entitlement_overrides_value_chk" CHECK (jsonb_typeof("organization_entitlement_overrides"."value") in ('boolean', 'string', 'number')),
	CONSTRAINT "organization_entitlement_overrides_reason_chk" CHECK (char_length("organization_entitlement_overrides"."reason") BETWEEN 1 AND 500)
);
--> statement-breakpoint
CREATE TABLE "organization_entitlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"resolved" jsonb NOT NULL,
	"access_state" "organization_access_state" DEFAULT 'full' NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_entitlements_version_chk" CHECK ("organization_entitlements"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "organization_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"module_key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"changed_by" uuid,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_modules_key_chk" CHECK ("organization_modules"."module_key" like 'module.%')
);
--> statement-breakpoint
CREATE TABLE "subscription_addons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"addon_id" uuid NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_addons_quantity_chk" CHECK ("subscription_addons"."quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" "subscription_status" DEFAULT 'created' NOT NULL,
	"provider" text,
	"provider_subscription_ref" text,
	"trial_ends_at" timestamp with time zone,
	"current_period_start" timestamp with time zone,
	"current_period_end" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"canceled_at" timestamp with time zone,
	"last_event_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscriptions_period_chk" CHECK ("subscriptions"."current_period_start" is null or "subscriptions"."current_period_end" is null or "subscriptions"."current_period_end" > "subscriptions"."current_period_start"),
	CONSTRAINT "subscriptions_provider_pair_chk" CHECK (("subscriptions"."provider" is null) = ("subscriptions"."provider_subscription_ref" is null))
);
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "trial_used_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "limits_grace_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "addon_prices" ADD CONSTRAINT "addon_prices_addon_id_addons_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_entitlements" ADD CONSTRAINT "plan_entitlements_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_prices" ADD CONSTRAINT "plan_prices_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_entitlement_overrides" ADD CONSTRAINT "organization_entitlement_overrides_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_entitlement_overrides" ADD CONSTRAINT "organization_entitlement_overrides_granted_by_platform_admins_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_entitlements" ADD CONSTRAINT "organization_entitlements_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_modules" ADD CONSTRAINT "organization_modules_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_modules" ADD CONSTRAINT "organization_modules_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_addons" ADD CONSTRAINT "subscription_addons_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_addons" ADD CONSTRAINT "subscription_addons_addon_id_addons_id_fk" FOREIGN KEY ("addon_id") REFERENCES "public"."addons"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "addon_prices_addon_currency_interval_uidx" ON "addon_prices" USING btree ("addon_id","currency","interval");--> statement-breakpoint
CREATE INDEX "addon_prices_addon_idx" ON "addon_prices" USING btree ("addon_id");--> statement-breakpoint
CREATE UNIQUE INDEX "addons_code_uidx" ON "addons" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_entitlements_plan_key_uidx" ON "plan_entitlements" USING btree ("plan_id","key");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_prices_plan_currency_interval_uidx" ON "plan_prices" USING btree ("plan_id","currency","interval");--> statement-breakpoint
CREATE INDEX "plan_prices_plan_idx" ON "plan_prices" USING btree ("plan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plans_code_uidx" ON "plans" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_entitlement_overrides_org_key_uidx" ON "organization_entitlement_overrides" USING btree ("org_id","key");--> statement-breakpoint
CREATE INDEX "organization_entitlement_overrides_expires_idx" ON "organization_entitlement_overrides" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_entitlements_org_uidx" ON "organization_entitlements" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_modules_org_module_uidx" ON "organization_modules" USING btree ("org_id","module_key");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_addons_sub_addon_uidx" ON "subscription_addons" USING btree ("subscription_id","addon_id");--> statement-breakpoint
CREATE INDEX "subscription_addons_addon_idx" ON "subscription_addons" USING btree ("addon_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_org_live_uidx" ON "subscriptions" USING btree ("org_id") WHERE "subscriptions"."status" in ('created', 'trialing', 'active', 'past_due', 'canceling');--> statement-breakpoint
CREATE UNIQUE INDEX "subscriptions_provider_ref_uidx" ON "subscriptions" USING btree ("provider","provider_subscription_ref") WHERE "subscriptions"."provider_subscription_ref" is not null;--> statement-breakpoint
CREATE INDEX "subscriptions_org_idx" ON "subscriptions" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "subscriptions_plan_idx" ON "subscriptions" USING btree ("plan_id");--> statement-breakpoint
CREATE INDEX "subscriptions_period_end_idx" ON "subscriptions" USING btree ("current_period_end");