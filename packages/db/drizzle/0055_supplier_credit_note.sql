CREATE TYPE "public"."supplier_credit_note_status" AS ENUM('DRAFT', 'POSTED', 'REVERSED');--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD CONSTRAINT "ux_vendor_bill_line_org_id" UNIQUE("org_id","id");
--> statement-breakpoint
CREATE TABLE "supplier_credit_note_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"supplier_credit_note_id" uuid NOT NULL,
	"vendor_bill_id" uuid NOT NULL,
	"allocated_amount" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_supplier_credit_note_alloc" UNIQUE("supplier_credit_note_id","vendor_bill_id"),
	CONSTRAINT "ck_supplier_credit_note_alloc_amount" CHECK ("supplier_credit_note_allocations"."allocated_amount" between 1 and 999999999999999)
);
--> statement-breakpoint
CREATE TABLE "supplier_credit_note_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"supplier_credit_note_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"purchase_return_line_id" uuid NOT NULL,
	"vendor_bill_id" uuid NOT NULL,
	"vendor_bill_line_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"base_unit_factor_snapshot" numeric(24, 12) NOT NULL,
	"quantity" numeric(18, 6) NOT NULL,
	"base_quantity" numeric(18, 6) NOT NULL,
	"credit_value" bigint DEFAULT 0 NOT NULL,
	"tax_rate_bps" integer DEFAULT 0 NOT NULL,
	"tax_amount" bigint DEFAULT 0 NOT NULL,
	"line_total_amount" bigint DEFAULT 0 NOT NULL,
	"engine_cost_amount" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_supplier_credit_note_line_no" UNIQUE("supplier_credit_note_id","line_no"),
	CONSTRAINT "ux_supplier_credit_note_line_pair" UNIQUE("supplier_credit_note_id","purchase_return_line_id","vendor_bill_line_id"),
	CONSTRAINT "ck_supplier_credit_note_line_qty" CHECK ("supplier_credit_note_lines"."quantity" > 0 and "supplier_credit_note_lines"."base_quantity" > 0),
	CONSTRAINT "ck_supplier_credit_note_line_amount" CHECK ("supplier_credit_note_lines"."credit_value" between 1 and 999999999999999 and "supplier_credit_note_lines"."tax_amount" between 0 and 999999999999999 and "supplier_credit_note_lines"."line_total_amount" = "supplier_credit_note_lines"."credit_value" + "supplier_credit_note_lines"."tax_amount" and "supplier_credit_note_lines"."engine_cost_amount" between 0 and 999999999999999)
);
--> statement-breakpoint
CREATE TABLE "supplier_credit_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"number" text NOT NULL,
	"party_id" uuid NOT NULL,
	"purchase_receipt_id" uuid NOT NULL,
	"credit_date" date NOT NULL,
	"supplier_reference" text,
	"reason" text,
	"notes" text,
	"status" "supplier_credit_note_status" DEFAULT 'DRAFT' NOT NULL,
	"currency" char(3) NOT NULL,
	"subtotal_amount" bigint DEFAULT 0 NOT NULL,
	"tax_amount" bigint DEFAULT 0 NOT NULL,
	"total_amount" bigint DEFAULT 0 NOT NULL,
	"engine_cost_amount" bigint DEFAULT 0 NOT NULL,
	"allocated_amount" bigint DEFAULT 0 NOT NULL,
	"unapplied_amount" bigint DEFAULT 0 NOT NULL,
	"journal_entry_id" uuid,
	"created_by" uuid,
	"posted_by" uuid,
	"posted_at" timestamp with time zone,
	"reversed_by" uuid,
	"reversed_at" timestamp with time zone,
	"reverse_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_supplier_credit_note_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_supplier_credit_note_number_fmt" CHECK ("supplier_credit_notes"."number" ~ '^SCN-[0-9]{6,}$'),
	CONSTRAINT "ck_supplier_credit_note_text_len" CHECK (("supplier_credit_notes"."supplier_reference" is null or char_length("supplier_credit_notes"."supplier_reference") <= 100) and ("supplier_credit_notes"."reason" is null or char_length("supplier_credit_notes"."reason") <= 500) and ("supplier_credit_notes"."notes" is null or char_length("supplier_credit_notes"."notes") <= 1000) and ("supplier_credit_notes"."reverse_reason" is null or char_length("supplier_credit_notes"."reverse_reason") <= 500)),
	CONSTRAINT "ck_supplier_credit_note_amount_max" CHECK ("supplier_credit_notes"."subtotal_amount" between 0 and 999999999999999 and "supplier_credit_notes"."tax_amount" between 0 and 999999999999999 and "supplier_credit_notes"."total_amount" between 0 and 999999999999999 and "supplier_credit_notes"."engine_cost_amount" between 0 and 999999999999999),
	CONSTRAINT "ck_supplier_credit_note_total" CHECK ("supplier_credit_notes"."total_amount" = "supplier_credit_notes"."subtotal_amount" + "supplier_credit_notes"."tax_amount"),
	CONSTRAINT "ck_supplier_credit_note_applied" CHECK ("supplier_credit_notes"."allocated_amount" >= 0 and "supplier_credit_notes"."unapplied_amount" >= 0 and "supplier_credit_notes"."allocated_amount" + "supplier_credit_notes"."unapplied_amount" = "supplier_credit_notes"."total_amount" or "supplier_credit_notes"."status" = 'DRAFT')
);
--> statement-breakpoint
ALTER TABLE "supplier_credit_note_allocations" ADD CONSTRAINT "supplier_credit_note_allocations_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_allocations" ADD CONSTRAINT "fk_supplier_credit_note_alloc_note" FOREIGN KEY ("org_id","supplier_credit_note_id") REFERENCES "public"."supplier_credit_notes"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_allocations" ADD CONSTRAINT "fk_supplier_credit_note_alloc_bill" FOREIGN KEY ("org_id","vendor_bill_id") REFERENCES "public"."vendor_bills"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "supplier_credit_note_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "supplier_credit_note_lines_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "fk_supplier_credit_note_line_note" FOREIGN KEY ("org_id","supplier_credit_note_id") REFERENCES "public"."supplier_credit_notes"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "fk_supplier_credit_note_line_return_line" FOREIGN KEY ("org_id","purchase_return_line_id") REFERENCES "public"."purchase_return_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "fk_supplier_credit_note_line_bill" FOREIGN KEY ("org_id","vendor_bill_id") REFERENCES "public"."vendor_bills"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "fk_supplier_credit_note_line_bill_line" FOREIGN KEY ("org_id","vendor_bill_line_id") REFERENCES "public"."vendor_bill_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_note_lines" ADD CONSTRAINT "fk_supplier_credit_note_line_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "supplier_credit_notes_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "supplier_credit_notes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "supplier_credit_notes_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "supplier_credit_notes_reversed_by_users_id_fk" FOREIGN KEY ("reversed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "fk_supplier_credit_note_receipt" FOREIGN KEY ("org_id","purchase_receipt_id") REFERENCES "public"."purchase_receipts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "fk_supplier_credit_note_party" FOREIGN KEY ("org_id","party_id") REFERENCES "public"."parties"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" ADD CONSTRAINT "fk_supplier_credit_note_journal" FOREIGN KEY ("org_id","journal_entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_alloc_bill" ON "supplier_credit_note_allocations" USING btree ("org_id","vendor_bill_id");--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_line_return_line" ON "supplier_credit_note_lines" USING btree ("org_id","purchase_return_line_id");--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_line_bill_line" ON "supplier_credit_note_lines" USING btree ("org_id","vendor_bill_line_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_supplier_credit_note_org_number" ON "supplier_credit_notes" USING btree ("org_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_supplier_credit_note_reference" ON "supplier_credit_notes" USING btree ("org_id","party_id",lower("supplier_reference")) WHERE "supplier_credit_notes"."supplier_reference" is not null and "supplier_credit_notes"."status" <> 'REVERSED';--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_party" ON "supplier_credit_notes" USING btree ("org_id","party_id");--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_receipt" ON "supplier_credit_notes" USING btree ("org_id","purchase_receipt_id");--> statement-breakpoint
CREATE INDEX "ix_supplier_credit_note_status" ON "supplier_credit_notes" USING btree ("org_id","status");