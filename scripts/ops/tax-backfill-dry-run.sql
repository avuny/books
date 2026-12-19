-- Tax module backfill: dry run (#1792)
--
-- Read-only. Every statement below is a SELECT. The apply block at the bottom is commented out and
-- stays that way until the owner approves the write.
--
-- Why: on production no organisation carries `module.tax`, whatever plan it is on, because the plan
-- seed is insert-only and the only module backfill (`STARTER_MODULES`) covers CRM and HR. The
-- resolver materialises each organisation's modules into `organization_entitlements.resolved`, so a
-- plan row alone does not flip the gate: affected organisations also need a recompute.

-- 1. Every plan version, and whether it carries module.tax.
SELECT p.code                      AS plan_code,
       p.name                      AS plan_name,
       v.version                   AS plan_version,
       v.status                    AS version_status,
       v.published_at,
       e.value                     AS module_tax_value,
       CASE WHEN e.key IS NULL THEN 'MISSING' ELSE 'present' END AS tax_row
FROM plans p
JOIN plan_versions v ON v.plan_id = p.id
LEFT JOIN plan_entitlements e
       ON e.plan_version_id = v.id AND e.key = 'module.tax'
ORDER BY p.tier, p.code, v.version;

-- 2. The rows the backfill would insert: the published version of every system plan that lacks it.
SELECT p.code AS plan_code, v.id AS plan_version_id, v.version
FROM plans p
JOIN plan_versions v ON v.plan_id = p.id
WHERE p.code IN ('free', 'pro', 'max', 'legacy')
  AND v.status = 'published'
  AND NOT EXISTS (
    SELECT 1 FROM plan_entitlements e
    WHERE e.plan_version_id = v.id AND e.key = 'module.tax'
  )
ORDER BY p.code;

-- 3. Organisations reached through a subscription, by plan version and status.
SELECT p.code AS plan_code, v.version AS plan_version, s.status,
       count(DISTINCT s.org_id) AS orgs
FROM subscriptions s
JOIN plan_versions v ON v.id = s.plan_version_id
JOIN plans p ON p.id = v.plan_id
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;

-- 4. Organisations with no subscription row. They resolve through the plan flagged
--    metadata.defaultForNewOrgs; if none is flagged they resolve with core only.
SELECT count(*) AS orgs_without_subscription
FROM organizations o
WHERE NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.org_id = o.id);

SELECT p.code AS default_plan_code, p.name
FROM plans p
WHERE (p.metadata ->> 'defaultForNewOrgs')::boolean IS TRUE;

-- 5. Organisation-level overrides on module.tax. These would keep tax off after the backfill and
--    are the only rows that make the outcome per-organisation rather than uniform.
SELECT o.name AS org_name, ov.key, ov.value, ov.reason, ov.created_at
FROM organization_entitlement_overrides ov
JOIN organizations o ON o.id = ov.org_id
WHERE ov.key = 'module.tax'
ORDER BY ov.created_at;

-- 6. Organisation-level switches on module.tax, same purpose.
SELECT o.name AS org_name, m.module_key, m.enabled, m.changed_at
FROM organization_modules m
JOIN organizations o ON o.id = m.org_id
WHERE m.module_key = 'module.tax'
ORDER BY m.changed_at;

-- 7. Organisations whose stored snapshot does not have tax enabled. These are the rows the
--    recompute has to touch; the count is the real blast radius of the change.
--
--    The resolver writes three module states (packages/entitlements/src/resolver.ts): 'locked'
--    when the organisation is not entitled, 'off' when it is entitled but switched off, and
--    'enabled' when it is entitled, switched on and its dependencies are enabled. There is no
--    'disabled' state, so a predicate looking for one reports 0 on a database where every
--    organisation has tax locked, which understates the blast radius to nothing.
SELECT coalesce(oe.resolved -> 'modules' -> 'tax' ->> 'state', 'absent') AS tax_state,
       count(*) AS orgs
FROM organization_entitlements oe
GROUP BY 1
ORDER BY 2 DESC;

-- 7b. The organisations themselves, so the recompute set is named rather than counted. 'off' is
--     included: tax is entitled there but switched off, and the switch is a separate decision.
SELECT o.name, oe.resolved -> 'modules' -> 'tax' AS tax_entry
FROM organization_entitlements oe
JOIN organizations o ON o.id = oe.org_id
WHERE oe.resolved -> 'modules' -> 'tax' ->> 'state' IS DISTINCT FROM 'enabled'
ORDER BY o.name;

-- 8. Tax data that becomes reachable. If any of these are non-zero the organisation already wrote
--    tax rows while the module was locked, which is its own finding: those rows start being used
--    the moment the gate opens.
SELECT 'tax_codes'    AS table_name, count(*) FROM tax_codes
UNION ALL SELECT 'tax_rates',       count(*) FROM tax_rates
UNION ALL SELECT 'tax_classes',     count(*) FROM tax_classes
UNION ALL SELECT 'tax_groups',      count(*) FROM tax_groups
UNION ALL SELECT 'tax_rules',       count(*) FROM tax_rules
UNION ALL SELECT 'tax_policies',    count(*) FROM tax_policies
UNION ALL SELECT 'tax_lines',       count(*) FROM tax_lines
UNION ALL SELECT 'tax_party_profiles', count(*) FROM tax_party_profiles;

-- 9. Money check. Opening the module does not change a price, a posting or an invoice total by
--    itself: tax only reaches a posting through a configured rule. This query counts the
--    documents that already carry a tax line, so the answer to "does anything change in money
--    terms" is a number rather than an opinion.
SELECT count(*) AS tax_lines_written,
       coalesce(sum(base_minor), 0) AS base_minor_total,
       coalesce(sum(tax_minor), 0) AS tax_minor_total
FROM tax_lines;

-- ---------------------------------------------------------------------------------------------
-- APPLY (do not run without the owner's approval of this dry run)
--
-- INSERT INTO plan_entitlements (plan_version_id, key, kind, value)
-- SELECT v.id, 'module.tax', 'module', 'true'::jsonb
-- FROM plans p
-- JOIN plan_versions v ON v.plan_id = p.id
-- WHERE p.code IN ('free', 'pro', 'max', 'legacy')
--   AND v.status = 'published'
--   AND NOT EXISTS (
--     SELECT 1 FROM plan_entitlements e
--     WHERE e.plan_version_id = v.id AND e.key = 'module.tax'
--   )
-- ON CONFLICT (plan_version_id, key) DO NOTHING;
--
-- Then recompute the affected organisations (apps/server `recomputeEntitlements`), because the
-- module gate reads `organization_entitlements.resolved`, not the plan row.
-- ---------------------------------------------------------------------------------------------
