ALTER TABLE "business_application_version_modes" ADD COLUMN "label_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "business_application_version_sections" ADD COLUMN "label_translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "business_application_version_modes" SET "label_translations" = jsonb_build_object('ar', "label_ar") WHERE "label_ar" <> '';--> statement-breakpoint
UPDATE "business_application_version_sections" SET "label_translations" = jsonb_build_object('ar', "label_ar") WHERE "label_ar" <> '';
