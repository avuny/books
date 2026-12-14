-- Existing organizations keep everything they have today: they start on the hidden `legacy` plan
-- (saas-architecture SPEC R20, Q10). The plan's module entitlements are filled by the deploy seed
-- (syncSystemPlans); organizations created after this migration are not assigned here.
INSERT INTO "plans" ("code", "name", "tier", "is_public", "is_purchasable", "trial_days", "sort")
VALUES ('legacy', 'Legacy', 3, false, false, 0, 90)
ON CONFLICT ("code") DO NOTHING;--> statement-breakpoint
INSERT INTO "subscriptions" ("org_id", "plan_id", "status")
SELECT o."id", p."id", 'active'
FROM "organizations" o
CROSS JOIN (SELECT "id" FROM "plans" WHERE "code" = 'legacy') p
WHERE NOT EXISTS (
  SELECT 1 FROM "subscriptions" s
  WHERE s."org_id" = o."id"
    AND s."status" IN ('created', 'trialing', 'active', 'past_due', 'canceling')
);
