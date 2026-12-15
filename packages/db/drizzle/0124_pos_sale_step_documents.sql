CREATE TABLE "pos_sale_step_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"pos_sale_id" uuid NOT NULL,
	"step" "pos_sale_step" NOT NULL,
	"document_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pos_sale_step_documents" ADD CONSTRAINT "pos_sale_step_documents_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos_sale_step_documents" ADD CONSTRAINT "fk_pos_sale_step_sale" FOREIGN KEY ("org_id","pos_sale_id") REFERENCES "public"."pos_sales"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_pos_sale_step_document" ON "pos_sale_step_documents" USING btree ("pos_sale_id","step");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_pos_sale_step_document_id" ON "pos_sale_step_documents" USING btree ("org_id","document_id");