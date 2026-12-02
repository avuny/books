CREATE TYPE "public"."assembly_order_status" AS ENUM('DRAFT', 'POSTED', 'REVERSED', 'CANCELLED');--> statement-breakpoint
CREATE TABLE "assembly_order_components" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"assembly_order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"from_location_id" uuid NOT NULL,
	"batch_id" uuid,
	"unit_id" uuid NOT NULL,
	"qty" numeric(18, 6) NOT NULL,
	"conversion_factor_snapshot" numeric(24, 12) NOT NULL,
	"base_qty" numeric(18, 6) NOT NULL,
	"planned_base_qty" numeric(18, 6),
	"bom_line_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_component_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_component_line_no" UNIQUE("assembly_order_id","line_no"),
	CONSTRAINT "ck_assembly_component_qty_positive" CHECK ("assembly_order_components"."qty" > 0),
	CONSTRAINT "ck_assembly_component_base_qty_positive" CHECK ("assembly_order_components"."base_qty" > 0),
	CONSTRAINT "ck_assembly_component_planned_positive" CHECK ("assembly_order_components"."planned_base_qty" is null or "assembly_order_components"."planned_base_qty" > 0),
	CONSTRAINT "ck_assembly_component_notes_len" CHECK ("assembly_order_components"."notes" is null or char_length("assembly_order_components"."notes") <= 300)
);
--> statement-breakpoint
CREATE TABLE "assembly_order_consumptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"assembly_order_id" uuid NOT NULL,
	"component_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"from_location_id" uuid NOT NULL,
	"batch_id" uuid,
	"base_qty" numeric(18, 6) NOT NULL,
	"posting_seq" integer DEFAULT 1 NOT NULL,
	"movement_line_id" uuid NOT NULL,
	"value_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_consumption_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_consumption_movement_line" UNIQUE("org_id","movement_line_id"),
	CONSTRAINT "ck_assembly_consumption_qty_positive" CHECK ("assembly_order_consumptions"."base_qty" > 0),
	CONSTRAINT "ck_assembly_consumption_value" CHECK ("assembly_order_consumptions"."value_minor" >= 0),
	CONSTRAINT "ck_assembly_consumption_seq" CHECK ("assembly_order_consumptions"."posting_seq" >= 1)
);
--> statement-breakpoint
CREATE TABLE "assembly_order_cost_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"assembly_order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"cost_type_id" uuid NOT NULL,
	"description" text,
	"quantity" numeric(18, 6),
	"rate_minor" bigint,
	"amount_minor" bigint NOT NULL,
	"scales_with_qty" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_cost_line_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_cost_line_line_no" UNIQUE("assembly_order_id","line_no"),
	CONSTRAINT "ck_assembly_cost_line_amount" CHECK ("assembly_order_cost_lines"."amount_minor" >= 0),
	CONSTRAINT "ck_assembly_cost_line_quantity" CHECK ("assembly_order_cost_lines"."quantity" is null or "assembly_order_cost_lines"."quantity" >= 0),
	CONSTRAINT "ck_assembly_cost_line_rate" CHECK ("assembly_order_cost_lines"."rate_minor" is null or "assembly_order_cost_lines"."rate_minor" >= 0),
	CONSTRAINT "ck_assembly_cost_line_description_len" CHECK ("assembly_order_cost_lines"."description" is null or char_length("assembly_order_cost_lines"."description") <= 200)
);
--> statement-breakpoint
CREATE TABLE "assembly_order_outputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"assembly_order_id" uuid NOT NULL,
	"line_no" integer NOT NULL,
	"item_id" uuid NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"to_location_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"qty" numeric(18, 6) NOT NULL,
	"conversion_factor_snapshot" numeric(24, 12) NOT NULL,
	"base_qty" numeric(18, 6) NOT NULL,
	"batch_number" text,
	"expires_on" date,
	"result_batch_id" uuid,
	"result_movement_line_id" uuid,
	"result_cost_layer_id" uuid,
	"result_value_minor" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_output_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_output_line_no" UNIQUE("assembly_order_id","line_no"),
	CONSTRAINT "ck_assembly_output_qty_positive" CHECK ("assembly_order_outputs"."qty" > 0),
	CONSTRAINT "ck_assembly_output_base_qty_positive" CHECK ("assembly_order_outputs"."base_qty" > 0),
	CONSTRAINT "ck_assembly_output_batch_number_len" CHECK ("assembly_order_outputs"."batch_number" is null or char_length("assembly_order_outputs"."batch_number") <= 60),
	CONSTRAINT "ck_assembly_output_result_value" CHECK ("assembly_order_outputs"."result_value_minor" is null or "assembly_order_outputs"."result_value_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "assembly_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"number" text NOT NULL,
	"status" "assembly_order_status" DEFAULT 'DRAFT' NOT NULL,
	"mode" text DEFAULT 'SINGLE_STEP' NOT NULL,
	"warehouse_id" uuid NOT NULL,
	"assembly_date" date NOT NULL,
	"bom_id" uuid,
	"notes" text,
	"currency" char(3),
	"material_cost_minor" bigint,
	"additional_cost_minor" bigint,
	"total_cost_minor" bigint,
	"consume_movement_id" uuid,
	"produce_movement_id" uuid,
	"journal_entry_id" uuid,
	"posted_at" timestamp with time zone,
	"posted_by" uuid,
	"reversed_at" timestamp with time zone,
	"reversed_by" uuid,
	"reverse_reason" text,
	"cancelled_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_order_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_order_org_number" UNIQUE("org_id","number"),
	CONSTRAINT "ck_assembly_order_number_fmt" CHECK ("assembly_orders"."number" ~ '^ASM-[0-9]{6,}$'),
	CONSTRAINT "ck_assembly_order_mode" CHECK ("assembly_orders"."mode" in ('SINGLE_STEP')),
	CONSTRAINT "ck_assembly_order_notes_len" CHECK ("assembly_orders"."notes" is null or char_length("assembly_orders"."notes") <= 500),
	CONSTRAINT "ck_assembly_order_reverse_reason_len" CHECK ("assembly_orders"."reverse_reason" is null or char_length("assembly_orders"."reverse_reason") <= 500),
	CONSTRAINT "ck_assembly_order_currency_fmt" CHECK ("assembly_orders"."currency" is null or "assembly_orders"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "ck_assembly_order_posted_fields" CHECK (("assembly_orders"."status" in ('DRAFT', 'CANCELLED')
            and "assembly_orders"."currency" is null and "assembly_orders"."material_cost_minor" is null and "assembly_orders"."additional_cost_minor" is null
            and "assembly_orders"."total_cost_minor" is null and "assembly_orders"."consume_movement_id" is null and "assembly_orders"."produce_movement_id" is null
            and "assembly_orders"."posted_at" is null)
          or ("assembly_orders"."status" in ('POSTED', 'REVERSED')
            and "assembly_orders"."currency" is not null and "assembly_orders"."material_cost_minor" is not null and "assembly_orders"."additional_cost_minor" is not null
            and "assembly_orders"."total_cost_minor" is not null and "assembly_orders"."consume_movement_id" is not null
            and "assembly_orders"."produce_movement_id" is not null and "assembly_orders"."posted_at" is not null)),
	CONSTRAINT "ck_assembly_order_reversed_fields" CHECK (("assembly_orders"."status" = 'REVERSED' and "assembly_orders"."reversed_at" is not null) or ("assembly_orders"."status" <> 'REVERSED' and "assembly_orders"."reversed_at" is null))
);
--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "assembly_order_components_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "assembly_order_components_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "fk_assembly_component_order" FOREIGN KEY ("org_id","assembly_order_id") REFERENCES "public"."assembly_orders"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "fk_assembly_component_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "fk_assembly_component_location" FOREIGN KEY ("org_id","warehouse_id","from_location_id") REFERENCES "public"."warehouse_locations"("org_id","warehouse_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_components" ADD CONSTRAINT "fk_assembly_component_batch" FOREIGN KEY ("org_id","item_id","batch_id") REFERENCES "public"."batches"("org_id","item_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "assembly_order_consumptions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "fk_assembly_consumption_order" FOREIGN KEY ("org_id","assembly_order_id") REFERENCES "public"."assembly_orders"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "fk_assembly_consumption_component" FOREIGN KEY ("org_id","component_id") REFERENCES "public"."assembly_order_components"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "fk_assembly_consumption_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "fk_assembly_consumption_batch" FOREIGN KEY ("org_id","item_id","batch_id") REFERENCES "public"."batches"("org_id","item_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_consumptions" ADD CONSTRAINT "fk_assembly_consumption_movement_line" FOREIGN KEY ("org_id","movement_line_id") REFERENCES "public"."stock_movement_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_cost_lines" ADD CONSTRAINT "assembly_order_cost_lines_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_cost_lines" ADD CONSTRAINT "fk_assembly_cost_line_order" FOREIGN KEY ("org_id","assembly_order_id") REFERENCES "public"."assembly_orders"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_cost_lines" ADD CONSTRAINT "fk_assembly_cost_line_type" FOREIGN KEY ("org_id","cost_type_id") REFERENCES "public"."assembly_cost_types"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "assembly_order_outputs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "assembly_order_outputs_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_order" FOREIGN KEY ("org_id","assembly_order_id") REFERENCES "public"."assembly_orders"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_item" FOREIGN KEY ("org_id","item_id") REFERENCES "public"."items"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_location" FOREIGN KEY ("org_id","warehouse_id","to_location_id") REFERENCES "public"."warehouse_locations"("org_id","warehouse_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_result_batch" FOREIGN KEY ("org_id","item_id","result_batch_id") REFERENCES "public"."batches"("org_id","item_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_result_line" FOREIGN KEY ("org_id","result_movement_line_id") REFERENCES "public"."stock_movement_lines"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_order_outputs" ADD CONSTRAINT "fk_assembly_output_result_layer" FOREIGN KEY ("org_id","result_cost_layer_id") REFERENCES "public"."inventory_cost_layers"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "assembly_orders_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "assembly_orders_posted_by_users_id_fk" FOREIGN KEY ("posted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "assembly_orders_reversed_by_users_id_fk" FOREIGN KEY ("reversed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "assembly_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "assembly_orders_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "fk_assembly_order_warehouse" FOREIGN KEY ("org_id","warehouse_id") REFERENCES "public"."warehouses"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "fk_assembly_order_consume_movement" FOREIGN KEY ("org_id","consume_movement_id") REFERENCES "public"."stock_movements"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "fk_assembly_order_produce_movement" FOREIGN KEY ("org_id","produce_movement_id") REFERENCES "public"."stock_movements"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_orders" ADD CONSTRAINT "fk_assembly_order_journal_entry" FOREIGN KEY ("org_id","journal_entry_id") REFERENCES "public"."journal_entries"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_assembly_component_dimensions" ON "assembly_order_components" USING btree ("assembly_order_id","item_id","from_location_id",coalesce("batch_id", '00000000-0000-0000-0000-000000000000'::uuid));--> statement-breakpoint
CREATE INDEX "ix_assembly_component_org_order" ON "assembly_order_components" USING btree ("org_id","assembly_order_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_component_org_item" ON "assembly_order_components" USING btree ("org_id","item_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_consumption_org_order" ON "assembly_order_consumptions" USING btree ("org_id","assembly_order_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_consumption_org_batch" ON "assembly_order_consumptions" USING btree ("org_id","batch_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_consumption_org_item" ON "assembly_order_consumptions" USING btree ("org_id","item_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_cost_line_org_type" ON "assembly_order_cost_lines" USING btree ("org_id","cost_type_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_output_org_order" ON "assembly_order_outputs" USING btree ("org_id","assembly_order_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_output_org_item" ON "assembly_order_outputs" USING btree ("org_id","item_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_output_org_batch" ON "assembly_order_outputs" USING btree ("org_id","result_batch_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_order_org_status_date" ON "assembly_orders" USING btree ("org_id","status","assembly_date");--> statement-breakpoint
CREATE INDEX "ix_assembly_order_org_bom" ON "assembly_orders" USING btree ("org_id","bom_id");--> statement-breakpoint
CREATE INDEX "ix_assembly_order_org_warehouse" ON "assembly_orders" USING btree ("org_id","warehouse_id");