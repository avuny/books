ALTER TABLE "sales_order_lines" ADD COLUMN "document_tax_status" text;
--> statement-breakpoint
UPDATE "sales_order_lines" SET "document_tax_status" = CASE WHEN "tax_code_id" IS NOT NULL THEN 'TAX_RESOLVED' ELSE 'TAX_UNKNOWN' END WHERE "document_tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "sales_order_lines" ALTER COLUMN "document_tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "ck_sales_order_line_document_tax_status" CHECK ("document_tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED', 'TAX_UNKNOWN'));
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN "document_tax_status" text;
--> statement-breakpoint
UPDATE "sales_invoice_lines" SET "document_tax_status" = CASE WHEN "tax_code_id" IS NOT NULL THEN 'TAX_RESOLVED' ELSE 'TAX_UNKNOWN' END WHERE "document_tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ALTER COLUMN "document_tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT "ck_sales_invoice_line_document_tax_status" CHECK ("document_tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED', 'TAX_UNKNOWN'));
