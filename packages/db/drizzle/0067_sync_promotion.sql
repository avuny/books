ALTER TABLE "sync_captures" ADD COLUMN "posted_document_id" uuid;
--> statement-breakpoint
ALTER TABLE "sync_captures" ADD COLUMN "promotion_error_code" text;
--> statement-breakpoint
CREATE INDEX "ix_sync_captures_posted_document" ON "sync_captures" USING btree ("posted_document_id");
