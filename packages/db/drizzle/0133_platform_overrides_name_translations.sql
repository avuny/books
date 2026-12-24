ALTER TABLE "module_overrides" ADD COLUMN "name_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "module_overrides" ADD COLUMN "description_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sidebar_overrides" ADD COLUMN "label_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "module_overrides" SET "name_translations" = jsonb_build_object('ar', "nameAr") WHERE "nameAr" IS NOT NULL AND "nameAr" <> '';--> statement-breakpoint
UPDATE "module_overrides" SET "description_translations" = jsonb_build_object('ar', "descriptionAr") WHERE "descriptionAr" IS NOT NULL AND "descriptionAr" <> '';--> statement-breakpoint
UPDATE "sidebar_overrides" SET "label_translations" = jsonb_build_object('ar', "labelAr") WHERE "labelAr" IS NOT NULL AND "labelAr" <> '';
