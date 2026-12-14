CREATE TYPE "public"."purchase_receipt_run_status" AS ENUM('PROCESSING', 'COMPLETED', 'FAILED', 'COMPENSATED');--> statement-breakpoint
CREATE TYPE "public"."purchase_receipt_run_step" AS ENUM('RECEIPT', 'RECEIPT_POST', 'BILL', 'BILL_POST', 'PAYMENT', 'PAYMENT_POST');--> statement-breakpoint
CREATE TABLE "purchase_receipt_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"purchase_order_id" uuid NOT NULL,
	"pays_now" boolean DEFAULT true NOT NULL,
	"status" "purchase_receipt_run_status" DEFAULT 'PROCESSING' NOT NULL,
	"step" "purchase_receipt_run_step",
	"failed_step" "purchase_receipt_run_step",
	"error_code" text,
	"purchase_receipt_id" uuid,
	"vendor_bill_id" uuid,
	"vendor_payment_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_purchase_receipt_run_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_purchase_receipt_run_key_len" CHECK (char_length("purchase_receipt_runs"."idempotency_key") between 8 and 100),
	CONSTRAINT "ck_purchase_receipt_run_hash_len" CHECK (char_length("purchase_receipt_runs"."request_hash") = 64),
	CONSTRAINT "ck_purchase_receipt_run_error_len" CHECK ("purchase_receipt_runs"."error_code" is null or char_length("purchase_receipt_runs"."error_code") <= 100),
	CONSTRAINT "ck_purchase_receipt_run_failed_fields" CHECK (("purchase_receipt_runs"."status" = 'FAILED') = ("purchase_receipt_runs"."failed_step" is not null))
);
--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "purchase_receipt_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "purchase_receipt_runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "fk_purchase_receipt_run_order" FOREIGN KEY ("org_id","purchase_order_id") REFERENCES "public"."purchase_orders"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "fk_purchase_receipt_run_receipt" FOREIGN KEY ("org_id","purchase_receipt_id") REFERENCES "public"."purchase_receipts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "fk_purchase_receipt_run_bill" FOREIGN KEY ("org_id","vendor_bill_id") REFERENCES "public"."vendor_bills"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_receipt_runs" ADD CONSTRAINT "fk_purchase_receipt_run_payment" FOREIGN KEY ("org_id","vendor_payment_id") REFERENCES "public"."vendor_payments"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_purchase_receipt_run_org_key" ON "purchase_receipt_runs" USING btree ("org_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "ix_purchase_receipt_run_status" ON "purchase_receipt_runs" USING btree ("org_id","status","created_at");--> statement-breakpoint
CREATE INDEX "ix_purchase_receipt_run_order" ON "purchase_receipt_runs" USING btree ("org_id","purchase_order_id","created_at");