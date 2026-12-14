ALTER TABLE "items" ADD COLUMN "unit_mode" text;--> statement-breakpoint
-- Backfill: an item whose collection is its auto-created single-unit collection
-- (exactly one unit, named "<unit name> (<symbol>)") is 'single'; every other item is 'collection'.
UPDATE "items" SET "unit_mode" = CASE
	WHEN (SELECT count(*) FROM "unit_collection_units" cu WHERE cu."unit_collection_id" = "items"."unit_collection_id") = 1
		AND EXISTS (
			SELECT 1 FROM "unit_collections" c
			JOIN "units" u ON u."id" = c."base_unit_id"
			WHERE c."id" = "items"."unit_collection_id" AND c."name" = u."name" || ' (' || u."symbol" || ')'
		)
	THEN 'single'
	ELSE 'collection'
END;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "unit_mode" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "ck_item_unit_mode" CHECK ("items"."unit_mode" in ('single', 'collection'));
