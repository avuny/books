ALTER TABLE "sales_orders" ADD COLUMN "withheld_amount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD COLUMN "tax_date" date;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD COLUMN "tax_code_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD COLUMN "tax_rate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD COLUMN "withheld_amount" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD COLUMN "tax_date" date;--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN "tax_code_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN "tax_rate_version_id" uuid;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "fk_sales_order_line_tax_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "fk_sales_order_line_tax_rate" FOREIGN KEY ("org_id","tax_rate_version_id") REFERENCES "public"."tax_rates"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT "fk_sales_invoice_line_tax_code" FOREIGN KEY ("org_id","tax_code_id") REFERENCES "public"."tax_codes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT "fk_sales_invoice_line_tax_rate" FOREIGN KEY ("org_id","tax_rate_version_id") REFERENCES "public"."tax_rates"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_orders" ADD CONSTRAINT "ck_sales_order_withheld" CHECK ("sales_orders"."withheld_amount" between 0 and "sales_orders"."total_amount");--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "ck_sales_invoice_withheld" CHECK ("sales_invoices"."withheld_amount" between 0 and "sales_invoices"."total_amount");
