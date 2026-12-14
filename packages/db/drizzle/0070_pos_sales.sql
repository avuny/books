CREATE TYPE "public"."pos_sale_status" AS ENUM('PROCESSING', 'COMPLETED', 'FAILED', 'COMPENSATED');--> statement-breakpoint
CREATE TYPE "public"."pos_sale_step" AS ENUM('ORDER', 'DELIVERY', 'INVOICE', 'PAYMENT');--> statement-breakpoint
CREATE TABLE "pos_sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" "pos_sale_status" DEFAULT 'PROCESSING' NOT NULL,
	"party_id" uuid NOT NULL,
	"sales_order_id" uuid,
	"sales_delivery_id" uuid,
	"sales_invoice_id" uuid,
	"customer_payment_id" uuid,
	"failed_step" "pos_sale_step",
	"error_code" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_pos_sale_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_pos_sale_key_len" CHECK (char_length("pos_sales"."idempotency_key") between 8 and 100),
	CONSTRAINT "ck_pos_sale_error_len" CHECK ("pos_sales"."error_code" is null or char_length("pos_sales"."error_code") <= 100),
	CONSTRAINT "ck_pos_sale_failed_fields" CHECK (("pos_sales"."status" = 'FAILED') = ("pos_sales"."failed_step" is not null))
);
--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "is_walk_in" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "pos_sales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "fk_pos_sale_party" FOREIGN KEY ("org_id","party_id") REFERENCES "public"."parties"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "fk_pos_sale_order" FOREIGN KEY ("org_id","sales_order_id") REFERENCES "public"."sales_orders"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "fk_pos_sale_delivery" FOREIGN KEY ("org_id","sales_delivery_id") REFERENCES "public"."sales_deliveries"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "fk_pos_sale_invoice" FOREIGN KEY ("org_id","sales_invoice_id") REFERENCES "public"."sales_invoices"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "fk_pos_sale_payment" FOREIGN KEY ("org_id","customer_payment_id") REFERENCES "public"."customer_payments"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_pos_sale_org_key" ON "pos_sales" USING btree ("org_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "ix_pos_sale_status" ON "pos_sales" USING btree ("org_id","status","created_at");--> statement-breakpoint
CREATE INDEX "ix_pos_sale_party" ON "pos_sales" USING btree ("org_id","party_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_party_org_walk_in" ON "parties" USING btree ("org_id") WHERE "parties"."is_walk_in";