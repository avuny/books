ALTER TABLE "inventory_adjustment_lines" ADD COLUMN "base_unit_factor_snapshot" numeric(24, 12);--> statement-breakpoint
ALTER TABLE "inventory_adjustment_lines" ADD COLUMN "factor_source" text;--> statement-breakpoint
ALTER TABLE "inventory_adjustment_lines" ADD COLUMN "factor_from_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory_adjustment_lines" ADD COLUMN "factor_to_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD COLUMN "base_unit_factor_snapshot" numeric(24, 12);--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD COLUMN "factor_source" text;--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD COLUMN "factor_from_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "inventory_transfer_lines" ADD COLUMN "factor_to_unit_id" uuid;
