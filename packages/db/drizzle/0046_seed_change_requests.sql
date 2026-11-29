CREATE TABLE "seed_change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_name" text NOT NULL,
	"title" text NOT NULL,
	"reason" text NOT NULL,
	"ops" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"exported_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "seed_change_requests" ADD CONSTRAINT "seed_change_requests_created_by_platform_admins_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."platform_admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "seed_change_requests_status_idx" ON "seed_change_requests" USING btree ("status");