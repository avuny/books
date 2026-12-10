CREATE TABLE "item_unit_migrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"from_mode" text NOT NULL,
	"to_mode" text NOT NULL,
	"from_base_unit_id" uuid NOT NULL,
	"to_base_unit_id" uuid NOT NULL,
	"from_collection_id" uuid NOT NULL,
	"to_collection_id" uuid NOT NULL,
	"preview_summary" jsonb NOT NULL,
	"applied_by" uuid,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_item_unit_migration_modes" CHECK ("item_unit_migrations"."from_mode" in ('single', 'collection') and "item_unit_migrations"."to_mode" in ('single', 'collection'))
);
--> statement-breakpoint
ALTER TABLE "item_unit_migrations" ADD CONSTRAINT "item_unit_migrations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_unit_migrations" ADD CONSTRAINT "item_unit_migrations_applied_by_users_id_fk" FOREIGN KEY ("applied_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_unit_migrations" ADD CONSTRAINT "fk_item_unit_migration_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_item_unit_migration_item" ON "item_unit_migrations" USING btree ("item_id","applied_at");--> statement-breakpoint
CREATE INDEX "ix_item_unit_migration_org" ON "item_unit_migrations" USING btree ("org_id","applied_at");