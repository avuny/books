ALTER TABLE "organization_business_applications" DROP CONSTRAINT "ck_org_business_applications_source";--> statement-breakpoint
ALTER TABLE "organization_business_applications" ADD CONSTRAINT "ck_org_business_applications_source" CHECK ("organization_business_applications"."source" IN ('admin', 'backfill', 'creation'));
