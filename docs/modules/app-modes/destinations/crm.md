# P0 destinations — CRM (Bot-004)

Scope from #628: CRM. Verified from code on `origin/dev`; nothing inferred from labels.
All four destinations belong to product suite `crm` and carry `requiresModuleEnabled: true` in their registry sidebar entries (`packages/contracts/src/modules/registry.ts`).

| Destination ID | Mode | Business resource (ModuleKey) | Product suite | Current route | Navigation permission | Entitlement | Web status | Mobile status | API enforcement | Offline behavior | Owner |
|---|---|---|---|---|---|---|---|---|---|---|---|
| crm.leads | crm | `lead` | crm | `/organization/$orgId/crm/leads` (+`/$leadId`) | Sidebar group `crm`, path `/crm/leads`, `permissionKeys` = grantable `lead` actions (`list` is a distinct grantable action, registry comment LP1); hidden unless `crm` module enabled | `crm` module enabled (sidebar gate + service gate) | shipped | absent (no route under `apps/mobile/src/app`) | Permission checked BEFORE a service-level module gate (`lead.service.ts`: `assertModuleEnabled` reads entitlement snapshot, `states["crm"] !== "enabled"` → moduleDisabled). **Gate applies to writes only; reads are permission-only** (code comment "Reads are not gated — only writes") | online-only | docs/modules/crm |
| crm.deals | crm | `opportunity` | crm | `/organization/$orgId/crm/opportunities` (+`/$opportunityId`, `/crm/pipeline`) | Sidebar path `/crm/opportunities`, `requiresModuleEnabled`; `list:opportunity` distinct; `win`/`lose` grantable lifecycle, `advance`/`reopen` event-only (endpoints check `update:opportunity`) | `crm` module enabled | shipped | absent | same lead pattern (permission first, module gate on writes) | online-only | docs/modules/crm |
| crm.campaigns | crm | `campaign` | crm | `/organization/$orgId/crm/campaigns` (+`/$campaignId`) | Sidebar path `/crm/campaigns`, `requiresModuleEnabled`; `list:campaign` distinct; lifecycle `activate`/`complete`/`cancel` and recipient add/remove are event-only, endpoints check `update:campaign` | `crm` module enabled | shipped | absent | same lead pattern | online-only | docs/modules/crm |
| crm.follow-ups | crm | `crm_activity` | crm | `/organization/$orgId/crm/follow-ups` | Sidebar path `/crm/follow-ups`, `requiresModuleEnabled`; `list:crm_activity` distinct; `complete` grantable, `cancel` event-only (checks `complete:crm_activity`) | `crm` module enabled | shipped | absent | same lead pattern | online-only | docs/modules/crm |

## Findings

- **F-C1:** CRM reads are not entitlement-gated at the service level (only writes are). Under App Modes, mode access would hide the destinations from navigation, but the list APIs stay permission-only. Documented here so P1/P3 do not assume read gating exists.
- **F-C2:** The lead/deal/campaign/activity timelines live on detail pages; the sidebar entries above are the complete CRM navigation surface. No other CRM route exists (verified by listing `apps/web/src/routes/organization/$orgId/crm/`).
