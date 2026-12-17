-- #1396: the item tax class, the input the line-level classifier has been missing.
--
-- Two nullable columns, no default and no backfill. Null means "this row declares no class", which is the honest
-- value for every existing row: nothing on the sales path has ever read a class off an item, so no existing row's
-- tax answer was derived from one. Writing a class into existing rows would invent a classification nobody made.
--
-- The class is a classification input, never a rate: the rate comes from the rule the class matches.
ALTER TABLE "item_categories" ADD COLUMN "tax_class_id" uuid;--> statement-breakpoint
ALTER TABLE "item_categories" ADD CONSTRAINT "fk_item_category_tax_class" FOREIGN KEY ("org_id","tax_class_id") REFERENCES "public"."tax_classes"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "tax_class_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "fk_item_tax_class" FOREIGN KEY ("org_id","tax_class_id") REFERENCES "public"."tax_classes"("org_id","id") ON DELETE restrict ON UPDATE no action;
