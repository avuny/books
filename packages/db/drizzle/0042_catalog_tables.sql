CREATE TABLE "catalog_features" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"show_on_pricing" boolean DEFAULT true NOT NULL,
	"value_type" text DEFAULT 'boolean' NOT NULL,
	"enum_values" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_value" jsonb DEFAULT 'false'::jsonb NOT NULL,
	"enforced_by" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_features_key_chk" CHECK ("catalog_features"."key" like 'feature.%'),
	CONSTRAINT "catalog_features_type_chk" CHECK ("catalog_features"."value_type" in ('boolean', 'enum'))
);
--> statement-breakpoint
CREATE TABLE "catalog_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"show_on_pricing" boolean DEFAULT true NOT NULL,
	"unit" text DEFAULT 'count' NOT NULL,
	"scope" text,
	"default_value" integer DEFAULT 0 NOT NULL,
	"enforced_by" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_limits_key_chk" CHECK ("catalog_limits"."key" like 'limit.%'),
	CONSTRAINT "catalog_limits_default_chk" CHECK ("catalog_limits"."default_value" >= -1)
);
--> statement-breakpoint
CREATE TABLE "catalog_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"module_key" text NOT NULL,
	"label" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon" text,
	"sort" integer DEFAULT 0 NOT NULL,
	"show_locked" boolean DEFAULT false NOT NULL,
	"default_on" boolean DEFAULT false NOT NULL,
	"show_on_pricing" boolean DEFAULT true NOT NULL,
	"enforced_by" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_modules_key_chk" CHECK ("catalog_modules"."key" = 'module.' || "catalog_modules"."module_key")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_features_key_uidx" ON "catalog_features" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_limits_key_uidx" ON "catalog_limits" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_modules_key_uidx" ON "catalog_modules" USING btree ("key");