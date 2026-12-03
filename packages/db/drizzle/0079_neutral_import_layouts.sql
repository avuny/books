-- Neutral import layout ids. The enum is rebuilt (Postgres cannot drop or rename values in place)
-- and stored rows are rewritten: import_jobs.source_system, external_identifiers.source_system and
-- mapping_templates.source_system. The mapping is one to one, so the unique constraints on
-- external_identifiers keep holding. Nothing is deleted.
ALTER TABLE "import_jobs" ALTER COLUMN "source_system" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "import_jobs" ALTER COLUMN "source_system" SET DATA TYPE text USING "source_system"::text;--> statement-breakpoint
DROP TYPE "public"."import_source_system";--> statement-breakpoint
UPDATE "import_jobs" SET "source_system" = CASE "source_system" WHEN 'quickbooks' THEN 'layout_1' WHEN 'zoho' THEN 'layout_2' WHEN 'odoo' THEN 'layout_3' ELSE "source_system" END;--> statement-breakpoint
CREATE TYPE "public"."import_source_system" AS ENUM('generic', 'layout_1', 'layout_2', 'layout_3');--> statement-breakpoint
ALTER TABLE "import_jobs" ALTER COLUMN "source_system" SET DATA TYPE "public"."import_source_system" USING "source_system"::"public"."import_source_system";--> statement-breakpoint
ALTER TABLE "import_jobs" ALTER COLUMN "source_system" SET DEFAULT 'generic';--> statement-breakpoint
UPDATE "external_identifiers" SET "source_system" = CASE "source_system" WHEN 'quickbooks' THEN 'layout_1' WHEN 'zoho' THEN 'layout_2' WHEN 'odoo' THEN 'layout_3' ELSE "source_system" END WHERE "source_system" IN ('quickbooks', 'zoho', 'odoo');--> statement-breakpoint
UPDATE "mapping_templates" SET "source_system" = CASE "source_system" WHEN 'quickbooks' THEN 'layout_1' WHEN 'zoho' THEN 'layout_2' WHEN 'odoo' THEN 'layout_3' ELSE "source_system" END WHERE "source_system" IN ('quickbooks', 'zoho', 'odoo');
