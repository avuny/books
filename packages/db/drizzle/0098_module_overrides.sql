CREATE TABLE "module_overrides" (
	"id" text PRIMARY KEY NOT NULL,
	"module" text NOT NULL,
	"nameEn" text,
	"nameAr" text,
	"descriptionEn" text,
	"descriptionAr" text,
	"updatedBy" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "module_overrides_module_unique" UNIQUE("module")
);
