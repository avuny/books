CREATE TYPE "public"."assembly_cost_kind" AS ENUM('LABOR', 'MACHINE', 'OVERHEAD', 'SERVICE', 'OTHER');--> statement-breakpoint
CREATE TABLE "assembly_cost_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"code" text,
	"name" text NOT NULL,
	"kind" "assembly_cost_kind" NOT NULL,
	"default_rate_minor" bigint,
	"unit_label" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_assembly_cost_type_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ux_assembly_cost_type_org_code" UNIQUE("org_id","code"),
	CONSTRAINT "ck_assembly_cost_type_name_len" CHECK (char_length("assembly_cost_types"."name") BETWEEN 1 AND 80),
	CONSTRAINT "ck_assembly_cost_type_code_len" CHECK ("assembly_cost_types"."code" is null or char_length("assembly_cost_types"."code") between 1 and 40),
	CONSTRAINT "ck_assembly_cost_type_unit_label_len" CHECK ("assembly_cost_types"."unit_label" is null or char_length("assembly_cost_types"."unit_label") between 1 and 20),
	CONSTRAINT "ck_assembly_cost_type_notes_len" CHECK ("assembly_cost_types"."notes" is null or char_length("assembly_cost_types"."notes") <= 300),
	CONSTRAINT "ck_assembly_cost_type_rate" CHECK ("assembly_cost_types"."default_rate_minor" is null or "assembly_cost_types"."default_rate_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "assembly_cost_types" ADD CONSTRAINT "assembly_cost_types_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assembly_cost_types" ADD CONSTRAINT "assembly_cost_types_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_assembly_cost_type_org_name" ON "assembly_cost_types" USING btree ("org_id",lower("name"));--> statement-breakpoint
CREATE INDEX "ix_assembly_cost_type_org_active" ON "assembly_cost_types" USING btree ("org_id","is_active");