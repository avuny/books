CREATE TYPE "public"."purchase_return_against" AS ENUM('UNBILLED', 'BILLED');--> statement-breakpoint
CREATE TYPE "public"."purchase_return_status" AS ENUM('DRAFT', 'POSTED', 'REVERSED');--> statement-breakpoint
CREATE TABLE "purchase_return_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"purchase_return_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"purchase_receipt_line_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"location_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"base_unit_factor_snapshot" numeric(24, 12) NOT NULL,
	"quantity" numeric(18, 6) NOT NULL,
	"base_quantity" numeric(18, 6) NOT NULL,
	"batch_id" uuid,
	"against" "purchase_return_against" DEFAULT 'UNBILLED' NOT NULL,
	"engine_cost_amount" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_purchase_return_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_purchase_return_line_no" UNIQUE("purchase_return_id","line_no"),
	CONSTRAINT "ux_purchase_return_line_receipt_line" UNIQUE("purchase_return_id","purchase_receipt_line_id","against"),
	CONSTRAINT "ck_purchase_return_line_qty" CHECK ("purchase_return_lines"."quantity" > 0 and "purchase_return_lines"."base_quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "purchase_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"number" text NOT NULL,
	"purchase_receipt_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	"return_date" date NOT NULL,
	"reason" text,
	"notes" text,
	"status" "purchase_return_status" DEFAULT 'DRAFT' NOT NULL,
	"currency" char(3) NOT NULL,
	"total_cost" bigint DEFAULT 0 NOT NULL,
	"stock_movement_id" uuid,
	"journal_entry_id" uuid,
	"created_by" uuid,
	"posted_by" uuid,
	"posted_at" timestamp with time zone,
	"reversed_by" uuid,
	"reversed_at" timestamp with time zone,
	"reverse_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_purchase_return_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_purchase_return_number_fmt" CHECK ("purchase_returns"."number" ~ '^PRT-[0-9]{6,}$'),
	CONSTRAINT "ck_purchase_return_text_len" CHECK (("purchase_returns"."reason" is null or char_length("purchase_returns"."reason") <= 500) and ("purchase_returns"."notes" is null or char_length("purchase_returns"."notes") <= 1000) and ("purchase_returns"."reverse_reason" is null or char_length("purchase_returns"."reverse_reason") <= 500))
);
--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "purchase_return_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "purchase_return_lines_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_return" FOREIGN KEY ("org_id","purchase_return_id") REFERENCES "public"."purchase_returns"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_receipt_line" FOREIGN KEY ("org_id","purchase_receipt_line_id") REFERENCES "public"."purchase_receipt_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_warehouse" FOREIGN KEY ("org_id","warehouse_id") REFERENCES "public"."warehouses"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_location" FOREIGN KEY ("org_id","warehouse_id","location_id") REFERENCES "public"."warehouse_locations"("org_id","warehouse_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_return_lines" ADD CONSTRAINT "fk_purchase_return_line_batch" FOREIGN KEY ("org_id","item_id","batch_id") REFERENCES "public"."batches"("org_id","item_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_reversed_by_users_id_fk" FOREIGN KEY ("reversed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "fk_purchase_return_receipt" FOREIGN KEY ("org_id","purchase_receipt_id") REFERENCES "public"."purchase_receipts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "fk_purchase_return_party" FOREIGN KEY ("org_id","party_id") REFERENCES "public"."parties"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "fk_purchase_return_movement" FOREIGN KEY ("org_id","stock_movement_id") REFERENCES "public"."stock_movements"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_returns" ADD CONSTRAINT "fk_purchase_return_journal" FOREIGN KEY ("org_id","journal_entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_purchase_return_line_receipt_line" ON "purchase_return_lines" USING btree ("org_id","purchase_receipt_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_purchase_return_org_number" ON "purchase_returns" USING btree ("org_id","number");--> statement-breakpoint
CREATE INDEX "ix_purchase_return_receipt" ON "purchase_returns" USING btree ("org_id","purchase_receipt_id");--> statement-breakpoint
CREATE INDEX "ix_purchase_return_status" ON "purchase_returns" USING btree ("org_id","status");