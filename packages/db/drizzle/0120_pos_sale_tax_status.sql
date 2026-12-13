ALTER TABLE "pos_sales" ADD COLUMN "tax_status" text;
--> statement-breakpoint
-- #1041: backfill from what the stored row can prove. A sale whose own invoice line carries a tax code proves the
-- classifier resolved a code, because the POS path passes a code only when the classifier answered RESOLVED. A null
-- code proves nothing either way: a sale written before #1358 never consulted configuration, and a sale written
-- after it that the classifier answered as not-configured has no code either. Those rows record TAX_UNKNOWN rather
-- than a not-configured claim the row cannot support.
UPDATE "pos_sales" AS s
SET "tax_status" = 'TAX_RESOLVED'
WHERE EXISTS (
  SELECT 1
  FROM "sales_invoice_lines" AS l
  WHERE l."org_id" = s."org_id"
    AND l."sales_invoice_id" = s."sales_invoice_id"
    AND l."tax_code_id" IS NOT NULL
);
--> statement-breakpoint
UPDATE "pos_sales" SET "tax_status" = 'TAX_UNKNOWN' WHERE "tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "pos_sales" ALTER COLUMN "tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "ck_pos_sale_tax_status" CHECK ("tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED', 'TAX_UNKNOWN'));
