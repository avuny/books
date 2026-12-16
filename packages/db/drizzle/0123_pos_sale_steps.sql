ALTER TABLE "pos_sales" ADD COLUMN "resolved_request" jsonb;--> statement-breakpoint
ALTER TABLE "pos_sales" ADD COLUMN "claimed_until" timestamp with time zone;