ALTER TABLE "sales_order_lines" ADD COLUMN "document_tax_status" text;
--> statement-breakpoint
-- Every pre-existing line is unrecorded. A non-null tax_code_id on an order line records that a caller sent a
-- code, not that a classification ran: nothing on that path consulted a classifier before this migration, and
-- confirm only snapshots a rate version. On an invoice line the same column carries whatever the source line
-- had, from an order or from a POS sale, and the migration cannot tell them apart without a join it should not
-- attempt. So the honest value for both tables is TAX_UNKNOWN, which claims neither configuration nor a zero.
UPDATE "sales_order_lines" SET "document_tax_status" = 'TAX_UNKNOWN' WHERE "document_tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "sales_order_lines" ALTER COLUMN "document_tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_order_lines" ADD CONSTRAINT "ck_sales_order_line_document_tax_status" CHECK ("document_tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED', 'TAX_UNKNOWN'));
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD COLUMN "document_tax_status" text;
--> statement-breakpoint
UPDATE "sales_invoice_lines" SET "document_tax_status" = 'TAX_UNKNOWN' WHERE "document_tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ALTER COLUMN "document_tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" ADD CONSTRAINT "ck_sales_invoice_line_document_tax_status" CHECK ("document_tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED', 'TAX_UNKNOWN'));
