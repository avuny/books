ALTER TABLE "sales_return_lines" ADD COLUMN "stock_movement_line_id" uuid;--> statement-breakpoint
CREATE INDEX "ix_sales_return_line_movement_line" ON "sales_return_lines" USING btree ("org_id","stock_movement_line_id") WHERE "sales_return_lines"."stock_movement_line_id" is not null;--> statement-breakpoint
ALTER TABLE "sales_return_lines" ADD CONSTRAINT "fk_sales_return_line_movement_line" FOREIGN KEY ("org_id","stock_movement_line_id") REFERENCES "public"."stock_movement_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;
