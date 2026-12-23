ALTER TABLE "units" ADD COLUMN "name_ar" text;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "ck_unit_name_ar_len" CHECK ("units"."name_ar" IS NULL OR char_length("units"."name_ar") BETWEEN 1 AND 60);;--> statement-breakpoint
-- #1223: Arabic names for the seeded system units (mirrors SYSTEM_UNITS in
-- @avuny/contracts; the seed sync keeps them current from here on).
-- Custom units keep name_ar NULL until their owner sets one.
UPDATE "units" AS u
SET "name_ar" = v.name_ar
FROM (VALUES
    ('pc', 'قطعة'),
    ('pr', 'زوج'),
    ('doz', 'دستة'),
    ('box', 'صندوق'),
    ('pack', 'عبوة'),
    ('ctn', 'كرتون'),
    ('bag', 'كيس'),
    ('roll', 'لفة'),
    ('set', 'مجموعة'),
    ('kg', 'كيلوغرام'),
    ('g', 'غرام'),
    ('mg', 'ملليغرام'),
    ('t', 'طن'),
    ('lb', 'رطل'),
    ('oz', 'أونصة'),
    ('m', 'متر'),
    ('cm', 'سنتيمتر'),
    ('mm', 'ملليمتر'),
    ('km', 'كيلومتر'),
    ('in', 'بوصة'),
    ('ft', 'قدم'),
    ('yd', 'ياردة'),
    ('m²', 'متر مربع'),
    ('cm²', 'سنتيمتر مربع'),
    ('ft²', 'قدم مربع'),
    ('L', 'لتر'),
    ('mL', 'ملليلتر'),
    ('m³', 'متر مكعب'),
    ('gal', 'غالون')
) AS v(symbol, name_ar)
WHERE u."org_id" IS NULL AND u."symbol" = v.symbol;
