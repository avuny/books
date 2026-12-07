CREATE TABLE "hr_profile_change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"employee_id" uuid NOT NULL,
	"field" text NOT NULL,
	"proposed_value" text NOT NULL,
	"requested_by" uuid NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"decided_by" uuid,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_hr_profile_change_request_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_hr_profile_change_request_status" CHECK ("hr_profile_change_requests"."status" IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED')),
	CONSTRAINT "ck_hr_profile_change_request_field_len" CHECK (char_length("hr_profile_change_requests"."field") BETWEEN 1 AND 64),
	CONSTRAINT "ck_hr_profile_change_request_proposed_value_len" CHECK (char_length("hr_profile_change_requests"."proposed_value") BETWEEN 1 AND 500),
	CONSTRAINT "ck_hr_profile_change_request_decision_note_len" CHECK (char_length("hr_profile_change_requests"."decision_note") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE INDEX "ix_hr_profile_change_request_org_employee" ON "hr_profile_change_requests" USING btree ("org_id","employee_id");--> statement-breakpoint
CREATE INDEX "ix_hr_profile_change_request_org_status" ON "hr_profile_change_requests" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_hr_profile_change_request_org_created" ON "hr_profile_change_requests" USING btree ("org_id","created_at");--> statement-breakpoint
ALTER TABLE "hr_profile_change_requests" ADD CONSTRAINT "hr_profile_change_requests_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
