-- migration-compat: the format check only widens - the previous release writes INV-###### and every such
-- value still satisfies it, and a null number is now allowed, so nothing it inserts can be rejected.
CREATE TABLE "sales_invoice_counters" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"last_number" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sales_invoices" DROP CONSTRAINT "ck_sales_invoice_number_fmt";--> statement-breakpoint

-- #2145: the seed below reads the numeric tail of every existing number, so it refuses to run on a
-- number it cannot read rather than seed a counter that is wrong for that organization. A value the
-- counter cannot continue (a manual edit, an import, an older prefix) fails the migration here,
-- naming the rows, instead of colliding with a number that already exists. The format constraint
-- above has enforced this shape since 0032, so this only fires on data loaded around it.
DO $$
DECLARE
  offending text;
BEGIN
  SELECT string_agg(format('org %s: %L', "org_id", "number"), '; ')
    INTO offending
    FROM "sales_invoices"
   WHERE "number" IS NOT NULL
     AND "number" !~ '^INV-[0-9]{6,}$';
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION '#2145: sales_invoices.number holds values the invoice counter cannot be seeded from, so this migration stops instead of seeding a wrong number - %', offending;
  END IF;

  SELECT string_agg(format('org %s: %L', "org_id", "number"), '; ')
    INTO offending
    FROM "sales_invoices"
   WHERE "number" IS NOT NULL
     AND substring("number" from 5)::numeric > 2147483647;
  IF offending IS NOT NULL THEN
    RAISE EXCEPTION '#2145: sales_invoices.number is above the counter range (2147483647) - %', offending;
  END IF;
END $$;--> statement-breakpoint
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
