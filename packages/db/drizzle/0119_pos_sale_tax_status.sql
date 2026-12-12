ALTER TABLE "pos_sales" ADD COLUMN "tax_status" text;
--> statement-breakpoint
UPDATE "pos_sales" SET "tax_status" = 'TAX_NOT_CONFIGURED' WHERE "tax_status" IS NULL;
--> statement-breakpoint
ALTER TABLE "pos_sales" ALTER COLUMN "tax_status" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "pos_sales" ADD CONSTRAINT "ck_pos_sale_tax_status" CHECK ("tax_status" in ('TAX_RESOLVED', 'TAX_NOT_CONFIGURED'));
