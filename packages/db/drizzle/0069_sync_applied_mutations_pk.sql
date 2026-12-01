DROP INDEX "ix_sync_applied_mutations_org";--> statement-breakpoint
ALTER TABLE "sync_applied_mutations" DROP CONSTRAINT "sync_applied_mutations_pkey";--> statement-breakpoint
ALTER TABLE "sync_applied_mutations" ADD CONSTRAINT "sync_applied_mutations_org_id_idempotency_key_pk" PRIMARY KEY("org_id","idempotency_key");