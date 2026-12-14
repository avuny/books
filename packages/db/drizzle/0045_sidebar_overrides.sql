CREATE TABLE "sidebar_overrides" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"labelEn" text,
	"labelAr" text,
	"icon" text,
	"sortOrder" integer,
	"hidden" boolean,
	"updatedBy" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL,
	"updatedAt" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "sidebar_overrides_kind_name_unique" UNIQUE("kind","name")
);
