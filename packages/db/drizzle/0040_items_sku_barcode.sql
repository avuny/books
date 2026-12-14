ALTER TABLE "items" ADD COLUMN "sku" text;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "barcode" text;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_item_org_sku" ON "items" USING btree ("org_id",lower("sku")) WHERE "items"."sku" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_item_org_barcode" ON "items" USING btree ("org_id","barcode") WHERE "items"."barcode" is not null;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "ck_item_sku_len" CHECK ("items"."sku" is null or char_length("items"."sku") BETWEEN 1 AND 100);--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "ck_item_barcode_len" CHECK ("items"."barcode" is null or char_length("items"."barcode") BETWEEN 1 AND 64);