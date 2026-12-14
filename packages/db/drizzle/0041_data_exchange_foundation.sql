CREATE TYPE "public"."import_error_policy" AS ENUM('SKIP_INVALID', 'STOP_ON_ERROR');--> statement-breakpoint
CREATE TYPE "public"."import_job_status" AS ENUM('UPLOADED', 'ANALYZED', 'MAPPED', 'VALIDATING', 'READY', 'PROCESSING', 'PAUSED', 'COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'CANCELLED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."import_mode" AS ENUM('CREATE_ONLY', 'UPDATE_ONLY', 'UPSERT');--> statement-breakpoint
CREATE TYPE "public"."import_source_system" AS ENUM('generic', 'quickbooks', 'zoho', 'odoo');--> statement-breakpoint
CREATE TYPE "public"."import_row_action" AS ENUM('CREATE', 'UPDATE', 'SKIP', 'UNCHANGED', 'REJECT');--> statement-breakpoint
CREATE TYPE "public"."import_row_status" AS ENUM('PENDING', 'CLAIMED', 'DONE', 'FAILED', 'RETRY', 'SKIPPED');--> statement-breakpoint
CREATE TYPE "public"."mapping_template_kind" AS ENUM('IMPORT', 'EXPORT');--> statement-breakpoint
CREATE TYPE "public"."mapping_template_visibility" AS ENUM('PRIVATE', 'ORG');--> statement-breakpoint
CREATE TYPE "public"."export_file_kind" AS ENUM('data', 'rejected', 'results', 'warnings', 'manifest');--> statement-breakpoint
CREATE TYPE "public"."export_file_owner_kind" AS ENUM('EXPORT', 'IMPORT_REPORT');--> statement-breakpoint
CREATE TYPE "public"."export_format" AS ENUM('csv', 'xlsx', 'json');--> statement-breakpoint
CREATE TYPE "public"."export_job_status" AS ENUM('QUEUED', 'GENERATING', 'READY', 'FAILED', 'CANCELLED', 'EXPIRED');--> statement-breakpoint
CREATE TABLE "import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"parent_job_id" uuid,
	"status" "import_job_status" DEFAULT 'UPLOADED' NOT NULL,
	"mode" "import_mode" DEFAULT 'CREATE_ONLY' NOT NULL,
	"error_policy" "import_error_policy" DEFAULT 'SKIP_INVALID' NOT NULL,
	"created_by" uuid NOT NULL,
	"source_system" "import_source_system" DEFAULT 'generic' NOT NULL,
	"profile_key" text,
	"profile_version" text,
	"template_id" uuid,
	"template_version" integer,
	"file_name" text,
	"file_size" integer,
	"file_sha256" text,
	"parse_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"mapping" jsonb,
	"mapping_version" integer DEFAULT 0 NOT NULL,
	"validated_mapping_version" integer DEFAULT 0 NOT NULL,
	"reference_maps" jsonb,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"lock_key" text NOT NULL,
	"idempotency_key" text,
	"total_rows" integer DEFAULT 0 NOT NULL,
	"valid_rows" integer DEFAULT 0 NOT NULL,
	"invalid_rows" integer DEFAULT 0 NOT NULL,
	"created_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"unchanged_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"warning_count" integer DEFAULT 0 NOT NULL,
	"last_advance_at" timestamp with time zone,
	"error_count" integer DEFAULT 0 NOT NULL,
	"last_error_code" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"cancelled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_import_job_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_import_job_validated_version" CHECK ("import_jobs"."validated_mapping_version" <= "import_jobs"."mapping_version"),
	CONSTRAINT "ck_import_job_counts" CHECK ("import_jobs"."total_rows" >= 0 and "import_jobs"."valid_rows" >= 0 and "import_jobs"."invalid_rows" >= 0 and "import_jobs"."created_count" >= 0 and "import_jobs"."updated_count" >= 0 and "import_jobs"."unchanged_count" >= 0 and "import_jobs"."skipped_count" >= 0 and "import_jobs"."failed_count" >= 0 and "import_jobs"."warning_count" >= 0 and "import_jobs"."error_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "import_rows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"row_no" integer NOT NULL,
	"row_nos" integer[],
	"source" jsonb NOT NULL,
	"input" jsonb,
	"action" "import_row_action",
	"status" "import_row_status" DEFAULT 'PENDING' NOT NULL,
	"match" jsonb,
	"issues" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"result_entity" text,
	"result_id" uuid,
	"result_number" text,
	"trace_id" text,
	"executed_at" timestamp with time zone,
	CONSTRAINT "ux_import_row_job_no" UNIQUE("job_id","row_no"),
	CONSTRAINT "ck_import_row_attempt" CHECK ("import_rows"."attempt" >= 0),
	CONSTRAINT "ck_import_row_no" CHECK ("import_rows"."row_no" >= 1)
);
--> statement-breakpoint
CREATE TABLE "mapping_template_versions" (
	"org_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"definition" jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pk_mapping_template_version" PRIMARY KEY("template_id","version")
);
--> statement-breakpoint
CREATE TABLE "mapping_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"kind" "mapping_template_kind" NOT NULL,
	"entity" text NOT NULL,
	"name" text NOT NULL,
	"source_system" text,
	"profile_key" text,
	"profile_version" text,
	"definition" jsonb NOT NULL,
	"header_fingerprint" text,
	"visibility" "mapping_template_visibility" DEFAULT 'PRIVATE' NOT NULL,
	"owner_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_mapping_template_org_id" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "external_identifiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"entity" text NOT NULL,
	"source_system" text NOT NULL,
	"external_id" text NOT NULL,
	"internal_id" uuid NOT NULL,
	"first_job_id" uuid,
	"last_job_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_external_identifier_external" UNIQUE("org_id","entity","source_system","external_id"),
	CONSTRAINT "ux_external_identifier_internal" UNIQUE("org_id","entity","source_system","internal_id"),
	CONSTRAINT "ck_external_identifier_len" CHECK (char_length("external_identifiers"."external_id") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "export_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"owner_kind" "export_file_owner_kind" NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" "export_file_kind" NOT NULL,
	"chunk_no" integer NOT NULL,
	"bytes" "bytea" NOT NULL,
	"byte_length" integer NOT NULL,
	CONSTRAINT "ux_export_file_chunk" UNIQUE("owner_id","kind","chunk_no"),
	CONSTRAINT "ck_export_file_chunk" CHECK ("export_files"."chunk_no" >= 0 and "export_files"."byte_length" between 0 and 262144)
);
--> statement-breakpoint
CREATE TABLE "export_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"entity" text NOT NULL,
	"format" "export_format" NOT NULL,
	"profile_key" text,
	"profile_version" text,
	"template_id" uuid,
	"scope" jsonb NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "export_job_status" DEFAULT 'QUEUED' NOT NULL,
	"row_count" integer DEFAULT 0 NOT NULL,
	"file_name" text,
	"file_size" integer,
	"sha256" text,
	"last_key" text,
	"chunk_count" integer DEFAULT 0 NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error_code" text,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_export_job_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_export_job_counts" CHECK ("export_jobs"."row_count" >= 0 and "export_jobs"."chunk_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_cancelled_by_users_id_fk" FOREIGN KEY ("cancelled_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "import_rows_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_rows" ADD CONSTRAINT "fk_import_row_job" FOREIGN KEY ("org_id","job_id") REFERENCES "public"."import_jobs"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mapping_template_versions" ADD CONSTRAINT "mapping_template_versions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mapping_template_versions" ADD CONSTRAINT "mapping_template_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mapping_template_versions" ADD CONSTRAINT "fk_mapping_template_version_template" FOREIGN KEY ("org_id","template_id") REFERENCES "public"."mapping_templates"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mapping_templates" ADD CONSTRAINT "mapping_templates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mapping_templates" ADD CONSTRAINT "mapping_templates_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_identifiers" ADD CONSTRAINT "external_identifiers_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_files" ADD CONSTRAINT "export_files_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "export_jobs" ADD CONSTRAINT "export_jobs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_import_job_org_idempotency" ON "import_jobs" USING btree ("org_id","idempotency_key") WHERE "import_jobs"."idempotency_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_import_job_org_lock_processing" ON "import_jobs" USING btree ("org_id","lock_key") WHERE "import_jobs"."status" = 'PROCESSING';--> statement-breakpoint
CREATE INDEX "ix_import_job_org_creator" ON "import_jobs" USING btree ("org_id","created_by","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ix_import_job_org_status" ON "import_jobs" USING btree ("org_id","status");--> statement-breakpoint
CREATE INDEX "ix_import_row_claim" ON "import_rows" USING btree ("job_id","status","row_no");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_mapping_template_private_name" ON "mapping_templates" USING btree ("org_id","owner_id",lower("name"),"kind","entity") WHERE "mapping_templates"."visibility" = 'PRIVATE';--> statement-breakpoint
CREATE UNIQUE INDEX "ux_mapping_template_org_name" ON "mapping_templates" USING btree ("org_id",lower("name"),"kind","entity") WHERE "mapping_templates"."visibility" = 'ORG';--> statement-breakpoint
CREATE INDEX "ix_mapping_template_lookup" ON "mapping_templates" USING btree ("org_id","kind","entity","header_fingerprint");--> statement-breakpoint
CREATE INDEX "ix_external_identifier_internal" ON "external_identifiers" USING btree ("org_id","entity","internal_id");--> statement-breakpoint
CREATE INDEX "ix_export_file_org_owner" ON "export_files" USING btree ("org_id","owner_id");--> statement-breakpoint
CREATE INDEX "ix_export_job_org_creator" ON "export_jobs" USING btree ("org_id","created_by","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ix_export_job_org_status" ON "export_jobs" USING btree ("org_id","status");