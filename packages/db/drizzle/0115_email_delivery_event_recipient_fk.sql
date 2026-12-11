ALTER TABLE "email_delivery_events" DROP CONSTRAINT "email_delivery_events_send_recipient_id_email_send_recipients_id_fk";
--> statement-breakpoint
ALTER TABLE "email_delivery_events" ADD CONSTRAINT "email_delivery_events_org_recipient_fk" FOREIGN KEY ("org_id","send_recipient_id") REFERENCES "public"."email_send_recipients"("org_id","id") ON DELETE restrict ON UPDATE no action;
