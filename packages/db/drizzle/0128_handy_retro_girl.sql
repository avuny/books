DROP INDEX "ux_org_user_member";--> statement-breakpoint
DROP INDEX "ux_org_user_username";--> statement-breakpoint
ALTER TABLE "organization_users" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "organization_users" ADD COLUMN "removed_by" uuid;--> statement-breakpoint
ALTER TABLE "organization_users" ADD CONSTRAINT "organization_users_removed_by_organization_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."organization_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_org_user_member" ON "organization_users" USING btree ("org_id","user_id") WHERE "organization_users"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_org_user_username" ON "organization_users" USING btree ("org_id","username") WHERE "organization_users"."removed_at" is null;