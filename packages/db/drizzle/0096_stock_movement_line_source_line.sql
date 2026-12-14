ALTER TABLE "stock_movement_lines" ADD COLUMN "source_line_id" uuid;--> statement-breakpoint
CREATE INDEX "ix_stock_movement_line_org_source_line" ON "stock_movement_lines" USING btree ("org_id","source_line_id") WHERE "stock_movement_lines"."source_line_id" is not null;
