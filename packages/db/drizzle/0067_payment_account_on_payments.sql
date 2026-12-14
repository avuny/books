ALTER TABLE "vendor_payments" ADD COLUMN "payment_account_id" uuid;--> statement-breakpoint
ALTER TABLE "customer_payments" ADD COLUMN "payment_account_id" uuid;