ALTER TABLE "pos_sales" ADD COLUMN "tax_status" text DEFAULT 'TAX_NOT_CONFIGURED' NOT NULL;
ALTER TABLE "pos_sales" ADD CONSTRAINT "ck_pos_sale_tax_status" CHECK ("tax_status" in ('TAXED', 'TAX_NOT_CONFIGURED'));
