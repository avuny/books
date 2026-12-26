ALTER TABLE "tax_classes" ADD COLUMN "name_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_tax_class_org_name_ar" ON "tax_classes" USING btree ("org_id",lower(coalesce("name_translations"->>'ar', "name_en")));--> statement-breakpoint
ALTER TABLE "tax_groups" ADD COLUMN "name_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_tax_group_org_name_ar" ON "tax_groups" USING btree ("org_id",lower(coalesce("name_translations"->>'ar', "name_en")));--> statement-breakpoint
ALTER TABLE "tax_codes" ADD COLUMN "name_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_tax_code_org_name_ar" ON "tax_codes" USING btree ("org_id",lower(coalesce("name_translations"->>'ar', "name_en")));