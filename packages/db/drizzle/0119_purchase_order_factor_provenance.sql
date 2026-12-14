ALTER TABLE "purchase_order_lines" ADD COLUMN "factor_source" text;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD COLUMN "factor_from_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "purchase_order_lines" ADD COLUMN "factor_to_unit_id" uuid;
