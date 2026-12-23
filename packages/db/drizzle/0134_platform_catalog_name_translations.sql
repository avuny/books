ALTER TABLE "app_types" ADD COLUMN "name_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "business_applications" ADD COLUMN "label_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "business_applications" ADD COLUMN "description_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "app_types" SET "name_translations" = jsonb_build_object('ar', "name_ar") WHERE "name_ar" <> '';--> statement-breakpoint
UPDATE "business_applications" SET "label_translations" = jsonb_build_object('ar', "label_ar") WHERE "label_ar" <> '';--> statement-breakpoint
UPDATE "business_applications" SET "description_translations" = jsonb_build_object('ar', "description_ar") WHERE "description_ar" <> '';
