CREATE TABLE "sales_invoice_counters" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sales_invoices" DROP CONSTRAINT "ck_sales_invoice_number_fmt";--> statement-breakpoint
ALTER TABLE "sales_invoices" ALTER COLUMN "number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "sales_invoice_counters" ADD CONSTRAINT "sales_invoice_counters_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales_invoices" ADD CONSTRAINT "ck_sales_invoice_number_fmt" CHECK ("sales_invoices"."number" is null or "sales_invoices"."number" ~ '^INV-[0-9]{6,}$');--> statement-breakpoint
-- #2145: seed each organization's counter from the highest number it has already issued, so a number the
-- counter produces can never collide with one that exists. Existing drafts keep the number they were given;
-- the counter starts above every one of them.
INSERT INTO "sales_invoice_counters" ("org_id", "last_number")
SELECT "org_id", coalesce(max(substring("number" from 5)::bigint), 0)
FROM "sales_invoices"
WHERE "number" is not null
GROUP BY "org_id";
