CREATE TABLE "email_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"address" text NOT NULL,
	"status" text NOT NULL,
	"source" text NOT NULL,
	"evidence" text,
	"granted_at" timestamp with time zone,
	"withdrawn_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_email_consent_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_email_consent_status" CHECK ("email_consents"."status" IN ('GRANTED', 'WITHDRAWN')),
	CONSTRAINT "ck_email_consent_source" CHECK ("email_consents"."source" IN ('LEAD_CAPTURE', 'PARTY_RECORD', 'MANUAL', 'IMPORT', 'UNSUBSCRIBE')),
	CONSTRAINT "ck_email_consent_address_len" CHECK (char_length("email_consents"."address") BETWEEN 1 AND 254),
	CONSTRAINT "ck_email_consent_address_normalized" CHECK (("email_consents"."address" = lower(btrim("email_consents"."address")) AND "email_consents"."address" <> '')),
	CONSTRAINT "ck_email_consent_evidence_len" CHECK (char_length("email_consents"."evidence") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "email_delivery_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"send_recipient_id" uuid,
	"provider" text NOT NULL,
	"provider_event_id" text NOT NULL,
	"type" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_email_delivery_event_type" CHECK ("email_delivery_events"."type" IN ('DELIVERED', 'BOUNCED', 'COMPLAINED', 'OPENED', 'CLICKED', 'UNSUBSCRIBED')),
	CONSTRAINT "ck_email_delivery_event_mapping_pair" CHECK (("email_delivery_events"."send_recipient_id" IS NULL) = ("email_delivery_events"."org_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "email_org_settings" (
	"org_id" uuid PRIMARY KEY NOT NULL,
	"from_name" text,
	"reply_to" text,
	"footer_line" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_email_org_settings_from_name_len" CHECK (char_length("email_org_settings"."from_name") BETWEEN 1 AND 100),
	CONSTRAINT "ck_email_org_settings_reply_to_len" CHECK (char_length("email_org_settings"."reply_to") BETWEEN 1 AND 254),
	CONSTRAINT "ck_email_org_settings_reply_to_normalized" CHECK ("email_org_settings"."reply_to" IS NULL OR ("email_org_settings"."reply_to" = lower(btrim("email_org_settings"."reply_to")) AND "email_org_settings"."reply_to" <> '')),
	CONSTRAINT "ck_email_org_settings_footer_line_len" CHECK (char_length("email_org_settings"."footer_line") BETWEEN 0 AND 500)
);
--> statement-breakpoint
CREATE TABLE "email_send_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"send_id" uuid NOT NULL,
	"address" text NOT NULL,
	"display_name" text,
	"lead_id" uuid,
	"party_id" uuid,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"skip_reason" text,
	"provider_message_id" text,
	"attempt_count" integer DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"bounced_at" timestamp with time zone,
	"complained_at" timestamp with time zone,
	"unsubscribed_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"clicked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_email_send_recipient_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_email_send_recipient_status" CHECK ("email_send_recipients"."status" IN ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'SUPPRESSED', 'SKIPPED', 'FAILED', 'BOUNCED', 'COMPLAINED', 'UNSUBSCRIBED')),
	CONSTRAINT "ck_email_send_recipient_skip_reason" CHECK ("email_send_recipients"."skip_reason" IS NULL OR "email_send_recipients"."skip_reason" IN ('NO_ADDRESS', 'DUPLICATE', 'BATCH_CANCELLED', 'SUPPRESSED', 'NO_CONSENT')),
	CONSTRAINT "ck_email_address_len" CHECK (char_length("email_send_recipients"."address") BETWEEN 1 AND 254),
	CONSTRAINT "ck_email_send_recipient_address_normalized" CHECK (("email_send_recipients"."address" = lower(btrim("email_send_recipients"."address")) AND "email_send_recipients"."address" <> '')),
	CONSTRAINT "ck_email_send_recipient_display_name_len" CHECK (char_length("email_send_recipients"."display_name") BETWEEN 0 AND 200),
	CONSTRAINT "ck_email_send_recipient_one_addressee" CHECK (NOT ("email_send_recipients"."lead_id" IS NOT NULL AND "email_send_recipients"."party_id" IS NOT NULL)),
	CONSTRAINT "ck_email_send_recipient_attempt_count" CHECK ("email_send_recipients"."attempt_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "email_sends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"source_module" text NOT NULL,
	"source_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"body_text" text NOT NULL,
	"body_html" text,
	"from_name" text NOT NULL,
	"reply_to" text,
	"status" text DEFAULT 'QUEUED' NOT NULL,
	"recipient_count" integer NOT NULL,
	"deliverable_count" integer NOT NULL,
	"created_by" uuid,
	"queued_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ux_email_send_org_id" UNIQUE("org_id","id"),
	CONSTRAINT "ck_email_send_status" CHECK ("email_sends"."status" IN ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'CANCELLED')),
	CONSTRAINT "ck_email_send_source_module" CHECK ("email_sends"."source_module" IN ('crm_campaign')),
	CONSTRAINT "ck_email_send_subject_len" CHECK (char_length("email_sends"."subject") BETWEEN 1 AND 200),
	CONSTRAINT "ck_email_send_body_text_len" CHECK (char_length("email_sends"."body_text") BETWEEN 1 AND 100000),
	CONSTRAINT "ck_email_send_body_html_len" CHECK (char_length("email_sends"."body_html") BETWEEN 0 AND 200000),
	CONSTRAINT "ck_email_send_from_name_len" CHECK (char_length("email_sends"."from_name") BETWEEN 1 AND 100),
	CONSTRAINT "ck_email_send_reply_to_len" CHECK (char_length("email_sends"."reply_to") BETWEEN 1 AND 254),
	CONSTRAINT "ck_email_send_reply_to_normalized" CHECK ("email_sends"."reply_to" IS NULL OR ("email_sends"."reply_to" = lower(btrim("email_sends"."reply_to")) AND "email_sends"."reply_to" <> '')),
	CONSTRAINT "ck_email_send_counts" CHECK ("email_sends"."recipient_count" >= "email_sends"."deliverable_count" AND "email_sends"."deliverable_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "email_suppressions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid,
	"address" text NOT NULL,
	"reason" text NOT NULL,
	"source" text NOT NULL,
	"source_send_id" uuid,
	"removed_at" timestamp with time zone,
	"removed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_email_suppression_reason" CHECK ("email_suppressions"."reason" IN ('UNSUBSCRIBE', 'HARD_BOUNCE', 'SPAM_COMPLAINT', 'MANUAL')),
	CONSTRAINT "ck_email_suppression_source" CHECK ("email_suppressions"."source" IN ('UNSUBSCRIBE_LINK', 'PROVIDER_WEBHOOK', 'MANUAL', 'IMPORT')),
	CONSTRAINT "ck_email_suppression_address_len" CHECK (char_length("email_suppressions"."address") BETWEEN 1 AND 254),
	CONSTRAINT "ck_email_suppression_address_normalized" CHECK (("email_suppressions"."address" = lower(btrim("email_suppressions"."address")) AND "email_suppressions"."address" <> ''))
);
--> statement-breakpoint
ALTER TABLE "email_consents" ADD CONSTRAINT "email_consents_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_delivery_events" ADD CONSTRAINT "email_delivery_events_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_delivery_events" ADD CONSTRAINT "email_delivery_events_send_recipient_id_email_send_recipients_id_fk" FOREIGN KEY ("send_recipient_id") REFERENCES "public"."email_send_recipients"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_org_settings" ADD CONSTRAINT "email_org_settings_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_send_recipients" ADD CONSTRAINT "email_send_recipients_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_send_recipients" ADD CONSTRAINT "fk_email_send_recipient_org_send" FOREIGN KEY ("org_id","send_id") REFERENCES "public"."email_sends"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_sends" ADD CONSTRAINT "email_sends_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_sends" ADD CONSTRAINT "email_sends_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_suppressions" ADD CONSTRAINT "email_suppressions_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_suppressions" ADD CONSTRAINT "email_suppressions_removed_by_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_email_consent_org_address" ON "email_consents" USING btree ("org_id","address");--> statement-breakpoint
CREATE INDEX "ix_email_consent_org_status" ON "email_consents" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_email_delivery_event_provider_event" ON "email_delivery_events" USING btree ("provider","provider_event_id");--> statement-breakpoint
CREATE INDEX "ix_email_delivery_event_recipient_occurred" ON "email_delivery_events" USING btree ("send_recipient_id","occurred_at");--> statement-breakpoint
CREATE INDEX "ix_email_delivery_event_org_occurred" ON "email_delivery_events" USING btree ("org_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_email_send_recipient_send_address" ON "email_send_recipients" USING btree ("send_id","address");--> statement-breakpoint
CREATE INDEX "ix_email_send_recipient_org_address" ON "email_send_recipients" USING btree ("org_id","address");--> statement-breakpoint
CREATE INDEX "ix_email_send_recipient_send_status" ON "email_send_recipients" USING btree ("send_id","status");--> statement-breakpoint
CREATE INDEX "ix_email_send_recipient_provider_message" ON "email_send_recipients" USING btree ("provider_message_id") WHERE "email_send_recipients"."provider_message_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "ix_email_send_org_source_created" ON "email_sends" USING btree ("org_id","source_module","source_id","created_at");--> statement-breakpoint
CREATE INDEX "ix_email_send_status_queued" ON "email_sends" USING btree ("status","queued_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ux_email_suppression_org_address_active" ON "email_suppressions" USING btree ("org_id","address") WHERE "email_suppressions"."org_id" IS NOT NULL AND "email_suppressions"."removed_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ux_email_suppression_global_address_active" ON "email_suppressions" USING btree ("address") WHERE "email_suppressions"."org_id" IS NULL AND "email_suppressions"."removed_at" IS NULL;--> statement-breakpoint
CREATE INDEX "ix_email_suppression_org_created" ON "email_suppressions" USING btree ("org_id","created_at");