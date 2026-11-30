CREATE TABLE "bills_of_materials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"output_item_id" uuid NOT NULL,
	"output_unit_id" uuid NOT NULL,
	"output_qty" numeric(18, 6) NOT NULL,
	"output_conversion_factor_snapshot" numeric(24, 12) NOT NULL,
	"output_base_qty" numeric(18, 6) NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_bom_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_bom_code_len" CHECK (char_length("bills_of_materials"."code") BETWEEN 1 AND 40),
	CONSTRAINT "ck_bom_name_len" CHECK (char_length("bills_of_materials"."name") BETWEEN 1 AND 120),
	CONSTRAINT "ck_bom_notes_len" CHECK ("bills_of_materials"."notes" is null or char_length("bills_of_materials"."notes") <= 500),
	CONSTRAINT "ck_bom_output_qty_positive" CHECK ("bills_of_materials"."output_qty" > 0),
	CONSTRAINT "ck_bom_output_base_qty_positive" CHECK ("bills_of_materials"."output_base_qty" > 0)
);
--> statement-breakpoint
CREATE TABLE "bom_cost_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"bom_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"cost_type_id" uuid NOT NULL,
	"description" text,
	"quantity" numeric(18, 6),
	"rate_minor" bigint,
	"amount_minor" bigint NOT NULL,
	"scales_with_qty" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_bom_cost_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_bom_cost_line_bom_line_no" UNIQUE("bom_id","line_no"),
	CONSTRAINT "ck_bom_cost_line_amount" CHECK ("bom_cost_lines"."amount_minor" >= 0),
	CONSTRAINT "ck_bom_cost_line_quantity" CHECK ("bom_cost_lines"."quantity" is null or "bom_cost_lines"."quantity" >= 0),
	CONSTRAINT "ck_bom_cost_line_rate" CHECK ("bom_cost_lines"."rate_minor" is null or "bom_cost_lines"."rate_minor" >= 0),
	CONSTRAINT "ck_bom_cost_line_description_len" CHECK ("bom_cost_lines"."description" is null or char_length("bom_cost_lines"."description") <= 200)
);
--> statement-breakpoint
CREATE TABLE "bom_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"bom_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"qty" numeric(18, 6) NOT NULL,
	"conversion_factor_snapshot" numeric(24, 12) NOT NULL,
	"base_qty" numeric(18, 6) NOT NULL,
	"scrap_percent" numeric(5, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_bom_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_bom_line_bom_item" UNIQUE("bom_id","item_id"),
	CONSTRAINT "ux_bom_line_bom_line_no" UNIQUE("bom_id","line_no"),
	CONSTRAINT "ck_bom_line_qty_positive" CHECK ("bom_lines"."qty" > 0),
	CONSTRAINT "ck_bom_line_base_qty_positive" CHECK ("bom_lines"."base_qty" > 0),
	CONSTRAINT "ck_bom_line_scrap" CHECK ("bom_lines"."scrap_percent" >= 0 and "bom_lines"."scrap_percent" <= 100),
	CONSTRAINT "ck_bom_line_notes_len" CHECK ("bom_lines"."notes" is null or char_length("bom_lines"."notes") <= 300)
);
--> statement-breakpoint
ALTER TABLE "bills_of_materials" ADD CONSTRAINT "bills_of_materials_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills_of_materials" ADD CONSTRAINT "bills_of_materials_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills_of_materials" ADD CONSTRAINT "bills_of_materials_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills_of_materials" ADD CONSTRAINT "fk_bom_output_item" FOREIGN KEY ("org_id","output_item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_cost_lines" ADD CONSTRAINT "bom_cost_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_cost_lines" ADD CONSTRAINT "fk_bom_cost_line_bom" FOREIGN KEY ("org_id","bom_id") REFERENCES "public"."bills_of_materials"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_cost_lines" ADD CONSTRAINT "fk_bom_cost_line_type" FOREIGN KEY ("org_id","cost_type_id") REFERENCES "public"."assembly_cost_types"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_lines" ADD CONSTRAINT "bom_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_lines" ADD CONSTRAINT "fk_bom_line_bom" FOREIGN KEY ("org_id","bom_id") REFERENCES "public"."bills_of_materials"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_lines" ADD CONSTRAINT "fk_bom_line_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_bom_org_code" ON "bills_of_materials" USING btree ("org_id",lower("code"));--> statement-breakpoint
CREATE INDEX "ix_bom_org_output_item" ON "bills_of_materials" USING btree ("org_id","output_item_id");--> statement-breakpoint
CREATE INDEX "ix_bom_org_active" ON "bills_of_materials" USING btree ("org_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_bom_org_output_default" ON "bills_of_materials" USING btree ("org_id","output_item_id") WHERE "bills_of_materials"."is_default" and "bills_of_materials"."is_active";--> statement-breakpoint
CREATE INDEX "ix_bom_cost_line_org_type" ON "bom_cost_lines" USING btree ("org_id","cost_type_id");--> statement-breakpoint
CREATE INDEX "ix_bom_line_org_item" ON "bom_lines" USING btree ("org_id","item_id");