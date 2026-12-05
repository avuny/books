ALTER TABLE "business_application_versions" ADD COLUMN "catalog_snapshot_id" uuid;--> statement-breakpoint
ALTER TABLE "business_application_versions" ADD CONSTRAINT "business_application_versions_catalog_snapshot_id_app_catalog_snapshots_id_fk" FOREIGN KEY ("catalog_snapshot_id") REFERENCES "public"."app_catalog_snapshots"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_application_versions_snapshot_idx" ON "business_application_versions" USING btree ("catalog_snapshot_id");
