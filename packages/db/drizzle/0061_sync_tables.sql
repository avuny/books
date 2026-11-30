CREATE TABLE "sync_change_log" (
	"change_id" bigserial PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"client_entity_id" uuid,
	"server_entity_id" uuid,
	"op" text NOT NULL,
	"payload" jsonb NOT NULL,
	"version" bigint DEFAULT 1 NOT NULL,
	"actor_id" uuid,
	"device_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_change_log_entity" CHECK ("sync_change_log"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement')),
	CONSTRAINT "ck_sync_change_log_op" CHECK ("sync_change_log"."op" IN ('upsert', 'delete'))
);
--> statement-breakpoint
CREATE TABLE "sync_applied_mutations" (
	"idempotency_key" text PRIMARY KEY NOT NULL,
	"org_id" uuid NOT NULL,
	"payload_hash" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_state" (
	"org_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"device_id" text NOT NULL,
	"last_checkpoint" text,
	"last_sync_at" timestamp with time zone,
	"schema_version" bigint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_tombstones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"change_id" bigint NOT NULL,
	"deleted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_tombstones_entity" CHECK ("sync_tombstones"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement'))
);
--> statement-breakpoint
CREATE TABLE "sync_captures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"status" text DEFAULT 'CAPTURED' NOT NULL,
	"payload" jsonb NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_sync_captures_entity" CHECK ("sync_captures"."entity" IN ('item', 'party', 'sales_order', 'sales_invoice', 'customer_payment', 'stock_movement')),
	CONSTRAINT "ck_sync_captures_status" CHECK ("sync_captures"."status" IN ('CAPTURED', 'PROMOTED', 'FAILED', 'EXPIRED', 'VOIDED'))
);
--> statement-breakpoint
CREATE INDEX "ix_sync_change_log_org_change" ON "sync_change_log" USING btree ("org_id","change_id");--> statement-breakpoint
CREATE INDEX "ix_sync_change_log_org_entity" ON "sync_change_log" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
CREATE INDEX "ix_sync_applied_mutations_org" ON "sync_applied_mutations" USING btree ("org_id");--> statement-breakpoint
CREATE INDEX "ix_sync_tombstones_org_change" ON "sync_tombstones" USING btree ("org_id","change_id");--> statement-breakpoint
CREATE INDEX "ix_sync_captures_org_status" ON "sync_captures" USING btree ("org_id","status");
--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_state_org_user_device" ON "sync_state" USING btree ("org_id","user_id","device_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_tombstones_org_entity_row" ON "sync_tombstones" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sync_captures_org_entity_row" ON "sync_captures" USING btree ("org_id","entity","entity_id");--> statement-breakpoint
ALTER TABLE "sync_change_log" ADD CONSTRAINT "sync_change_log_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_applied_mutations" ADD CONSTRAINT "sync_applied_mutations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_state" ADD CONSTRAINT "sync_state_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_tombstones" ADD CONSTRAINT "sync_tombstones_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_captures" ADD CONSTRAINT "sync_captures_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;
