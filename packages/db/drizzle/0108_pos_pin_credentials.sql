CREATE TYPE "public"."pos_pin_status" AS ENUM('not_enrolled', 'active', 'reset_required', 'revoked');--> statement-breakpoint
CREATE TABLE "organization_pos_pin_throttles" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"window_started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_org_pos_pin_throttle_non_negative" CHECK ("organization_pos_pin_throttles"."failed_attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "organization_user_pos_credentials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"org_user_id" uuid NOT NULL,
	"status" "pos_pin_status" DEFAULT 'not_enrolled' NOT NULL,
	"pin_hash" text,
	"pin_salt" text,
	"pin_iterations" integer,
	"pin_pepper_version" integer,
	"enrolled_at" timestamp with time zone,
	"pin_updated_at" timestamp with time zone,
	"reset_at" timestamp with time zone,
	"reset_by_user_id" uuid,
	"revoked_at" timestamp with time zone,
	"revoked_by_user_id" uuid,
	"last_verified_at" timestamp with time zone,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"failure_window_started_at" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_org_user_pos_cred_org_member" UNIQUE("org_id","org_user_id"),
	CONSTRAINT "ck_org_user_pos_cred_active_has_hash" CHECK (("organization_user_pos_credentials"."status" <> 'active') or ("organization_user_pos_credentials"."pin_hash" is not null and "organization_user_pos_credentials"."pin_salt" is not null and "organization_user_pos_credentials"."pin_iterations" is not null and "organization_user_pos_credentials"."pin_iterations" > 0 and "organization_user_pos_credentials"."pin_pepper_version" is not null)),
	CONSTRAINT "ck_org_user_pos_cred_failed_attempts_non_negative" CHECK ("organization_user_pos_credentials"."failed_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "organization_users" ADD COLUMN "is_pos_pin_eligible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_pos_pin_throttles" ADD CONSTRAINT "organization_pos_pin_throttles_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_user_pos_credentials" ADD CONSTRAINT "organization_user_pos_credentials_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_user_pos_credentials" ADD CONSTRAINT "organization_user_pos_credentials_reset_by_user_id_users_id_fk" FOREIGN KEY ("reset_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_user_pos_credentials" ADD CONSTRAINT "organization_user_pos_credentials_revoked_by_user_id_users_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_user_pos_credentials" ADD CONSTRAINT "fk_org_user_pos_cred_member" FOREIGN KEY ("org_id","org_user_id") REFERENCES "public"."organization_users"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_org_user_pos_cred_member" ON "organization_user_pos_credentials" USING btree ("org_user_id");--> statement-breakpoint
ALTER TABLE "organization_users" ADD CONSTRAINT "ck_org_user_portal_not_pin_eligible" CHECK (not ("organization_users"."type" = 'portal' and "organization_users"."is_pos_pin_eligible"));