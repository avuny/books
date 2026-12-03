ALTER TABLE "purchase_orders" ADD COLUMN "withheld_amount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD COLUMN "tax_date" date;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD COLUMN "tax_code_id" uuid;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD COLUMN "tax_rate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD COLUMN "withheld_amount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD COLUMN "tax_date" date;--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD COLUMN "tax_code_id" uuid;--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD COLUMN "tax_rate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD COLUMN "tax_input_amount" bigint;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "fk_purchase_order_line_tax_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "fk_purchase_order_line_tax_rate" FOREIGN KEY ("org_id","tax_rate_version_id") REFERENCES "public"."tax_rates"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD CONSTRAINT "fk_vendor_bill_line_tax_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_bill_lines" ADD CONSTRAINT "fk_vendor_bill_line_tax_rate" FOREIGN KEY ("org_id","tax_rate_version_id") REFERENCES "public"."tax_rates"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "ck_purchase_order_withheld" CHECK ("purchase_orders"."withheld_amount" between 0 and "purchase_orders"."total_amount");--> statement-breakpoint
ALTER TABLE "vendor_bills" ADD CONSTRAINT "ck_vendor_bill_withheld" CHECK ("vendor_bills"."withheld_amount" between 0 and "vendor_bills"."total_amount");
