CREATE TYPE "public"."sales_return_status" AS ENUM('DRAFT', 'POSTED', 'REVERSED');--> statement-breakpoint
CREATE TYPE "public"."sales_return_condition" AS ENUM('RESTOCK', 'WRITE_OFF');--> statement-breakpoint
CREATE TYPE "public"."sales_return_reason_code" AS ENUM('DEFECTIVE', 'WRONG_ITEM', 'NOT_NEEDED', 'DAMAGED_IN_TRANSIT', 'OTHER');--> statement-breakpoint
CREATE TABLE "sales_returns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"number" text NOT NULL,
	"sales_delivery_id" uuid NOT NULL,
	"party_id" uuid NOT NULL,
	"customer_name_snapshot" text,
	"return_date" date NOT NULL,
	"notes" text,
	"currency" char(3) NOT NULL,
	"total_cost_amount" bigint DEFAULT 0 NOT NULL,
	"status" "sales_return_status" DEFAULT 'DRAFT' NOT NULL,
	"stock_movement_id" uuid,
	"journal_entry_id" uuid,
	"write_off_journal_entry_id" uuid,
	"write_off_source_id" uuid NOT NULL,
	"created_by" uuid,
	"posted_by" uuid,
	"posted_at" timestamp with time zone,
	"reversed_by" uuid,
	"reversed_at" timestamp with time zone,
	"reverse_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_sales_return_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_sales_return_number_fmt" CHECK ("sales_returns"."number" ~ '^SR-[0-9]{6,}$'),
	CONSTRAINT "ck_sales_return_text_len" CHECK (("sales_returns"."notes" is null or char_length("sales_returns"."notes") <= 1000) and ("sales_returns"."reverse_reason" is null or char_length("sales_returns"."reverse_reason") <= 500)),
	CONSTRAINT "ck_sales_return_total_cost" CHECK ("sales_returns"."total_cost_amount" >= 0),
	CONSTRAINT "ck_sales_return_posted_at" CHECK ("sales_returns"."status" = 'DRAFT' or "sales_returns"."posted_at" is not null)
);
--> statement-breakpoint
CREATE TABLE "sales_return_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"sales_return_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"sales_delivery_line_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"base_unit_factor_snapshot" numeric(24, 12) NOT NULL,
	"quantity" numeric(18, 6) NOT NULL,
	"base_quantity" numeric(18, 6) NOT NULL,
	"batch_id" uuid,
	"condition" "sales_return_condition" NOT NULL,
	"reason_code" "sales_return_reason_code" NOT NULL,
	"reason_text" text,
	"warehouse_id" uuid,
	"location_id" uuid,
	"cost_amount" bigint DEFAULT 0 NOT NULL,
	"cost_entry_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_sales_return_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_sales_return_line_no" UNIQUE("sales_return_id","line_no"),
	CONSTRAINT "ck_sales_return_line_qty" CHECK ("sales_return_lines"."quantity" > 0 and "sales_return_lines"."base_quantity" > 0),
	CONSTRAINT "ck_sales_return_line_destination" CHECK (("sales_return_lines"."condition" = 'RESTOCK' and "sales_return_lines"."warehouse_id" is not null and "sales_return_lines"."location_id" is not null) or ("sales_return_lines"."condition" = 'WRITE_OFF' and "sales_return_lines"."warehouse_id" is null and "sales_return_lines"."location_id" is null)),
	CONSTRAINT "ck_sales_return_line_text_len" CHECK ("sales_return_lines"."reason_text" is null or char_length("sales_return_lines"."reason_text") <= 500)
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ux_sales_return_org_number" ON "sales_returns" USING btree ("org_id","number");--> statement-breakpoint
CREATE INDEX "ix_sales_return_delivery" ON "sales_returns" USING btree ("org_id","sales_delivery_id");--> statement-breakpoint
CREATE INDEX "ix_sales_return_status" ON "sales_returns" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_sales_return_date" ON "sales_returns" USING btree ("org_id","return_date");--> statement-breakpoint
CREATE INDEX "ix_sales_return_line_delivery_line" ON "sales_return_lines" USING btree ("org_id","sales_delivery_line_id");--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_delivery" FOREIGN KEY ("org_id","sales_delivery_id") REFERENCES "public"."sales_deliveries"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_party" FOREIGN KEY ("org_id","party_id") REFERENCES "public"."parties"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_movement" FOREIGN KEY ("org_id","stock_movement_id") REFERENCES "public"."stock_movements"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_journal" FOREIGN KEY ("org_id","journal_entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_write_off_journal" FOREIGN KEY ("org_id","write_off_journal_entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_created_by" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_posted_by" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_returns" ADD CONSTRAINT "fk_sales_return_reversed_by" FOREIGN KEY ("reversed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_return" FOREIGN KEY ("org_id","sales_return_id") REFERENCES "public"."sales_returns"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_delivery_line" FOREIGN KEY ("org_id","sales_delivery_line_id") REFERENCES "public"."sales_delivery_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_unit" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_warehouse" FOREIGN KEY ("org_id","warehouse_id") REFERENCES "public"."warehouses"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_location" FOREIGN KEY ("org_id","warehouse_id","location_id") REFERENCES "public"."warehouse_locations"("org_id","warehouse_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_batch" FOREIGN KEY ("org_id","item_id","batch_id") REFERENCES "public"."batches"("org_id","item_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_credit_notes" ADD COLUMN "sales_return_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_credit_notes" ADD CONSTRAINT "fk_sales_credit_note_return" FOREIGN KEY ("org_id","sales_return_id") REFERENCES "public"."sales_returns"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_sales_credit_note_return" ON "sales_credit_notes" USING btree ("org_id","sales_return_id");
