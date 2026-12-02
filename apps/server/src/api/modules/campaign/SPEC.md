# Campaign — Server Specification (CRM)

Canonical spec: `docs/modules/crm/campaign/SPEC.md` (business behaviour,
frontend requirements, public API contract). This file documents how the
backend implements it and must not redefine anything there. Where the two
disagree, the canonical spec wins and this file is corrected.

## Module layout

`apps/server/src/api/modules/campaign/` follows the canonical module
pattern (`apps/server/AGENTS.md`): `campaign.repository.ts` (Drizzle,
aggregate root `crm_campaigns` + owned child `crm_campaign_recipients`),
`campaign.service.ts` (six mandatory methods + lifecycle + recipients +
report), `campaign.mapper.ts`, `campaign.errors.ts` /
`campaign.error-map.ts`, `campaign.permissions.ts`, `campaign.rules.ts`
(pure transition / cost-pair / XOR rules), `deps.ts`, `testing.ts`,
`hono-routes/` (one file per endpoint), `campaign.routes.int.test.ts`,
`__tests__/campaign.service.spec.ts`.

## Cross-module ports

- **Party (read-only, via `PartyPort`)**: recipient enrolment validates a
  converted Party through `assertActiveRole(orgId, partyId, "CUSTOMER")`;
  the recipient summary resolves a display name best-effort through the
  Party service `get`. The campaign never queries Party tables.
- **Lead (attribution hook, CAM-R2)**: the *lead* service owns the hook.
  It calls back into this module through `getCampaignRepository()` (dynamic
  import in `lead/deps.ts`, opportunities-port precedent) to check that a
  `campaign_id` supplied at lead creation exists, is same-org, and is
  DRAFT/ACTIVE. The campaign service never writes `crm_leads`.
- **Report reads**: `getReport` queries `crm_leads` + `crm_opportunities`
  tables directly (same-CRM-family tables, lead-repository precedent of
  reading `crm_opportunities`); it never calls the lead/opportunity
  services and never writes.

## Notes

- Money on the wire is a digit string of minor units; the DB stores
  `bigint` (mode "number"). The mapper converts both ways.
- `restore` exists on the service (SPEC §6.2) but has no HTTP route in v1.
- `listOptions` exists on the service (mandatory six) but has no HTTP
  route in v1 (SPEC §6.1 lists exactly 12 endpoints); the Lead
  create-form campaign picker uses the list endpoint.
- No send endpoint, no tracking endpoint, no segment table (CAM-R4).
