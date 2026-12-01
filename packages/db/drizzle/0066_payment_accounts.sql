CREATE TABLE "payment_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"is_default_receipt" boolean DEFAULT false NOT NULL,
	"is_default_payment" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_payment_account_kind" CHECK ("payment_accounts"."kind" in ('cash', 'bank'))
);
--> statement-breakpoint
ALTER TABLE "payment_accounts" ADD CONSTRAINT "payment_accounts_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_accounts" ADD CONSTRAINT "fk_payment_account_account" FOREIGN KEY ("org_id","account_id") REFERENCES "public"."accounts"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_account_org_account" ON "payment_accounts" USING btree ("org_id","account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_account_default_receipt" ON "payment_accounts" USING btree ("org_id") WHERE "payment_accounts"."is_default_receipt";--> statement-breakpoint
CREATE UNIQUE INDEX "ux_payment_account_default_payment" ON "payment_accounts" USING btree ("org_id") WHERE "payment_accounts"."is_default_payment";--> statement-breakpoint
CREATE INDEX "ix_payment_account_org" ON "payment_accounts" USING btree ("org_id");