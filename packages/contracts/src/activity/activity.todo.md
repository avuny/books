# Activity — contracts TODO (ACT-P1, issue #238)

Task overview: activity contracts (SPEC §6). Branch
`bot-005/crm-activity-p1`. Companion file:
`apps/server/src/api/modules/activity/activity.todo.md`.

## Pending

- (none for P1 — see server todo for P2/P3/P4+P5)

## In Progress

- (none — P1 complete; see Verification)

## Completed

- [x] ACT-P1-01 Contracts: `ActivityType` / `ActivityStatus` (derived),
  error codes, Zod schemas, DTOs, locales en/ar — completed: 2026-11-30
  15:51
- [x] ACT-P1-02 Registry: `crm_activity` in
  `packages/contracts/src/modules/registry.ts`; `product: "crm"`;
  `complete` action registered; sidebar `/crm/follow-ups`;
  `list:crm_activity` for Viewer; role locale labels en/ar — completed:
  2026-11-30 15:51

## Blocked

- (none)

## Decisions and Notes

- `CRM_INVALID_TRANSITION` is shared with Lead (same string, separate
  const objects); `CRM_LEAD_NOT_FOUND` / `CRM_OPPORTUNITY_NOT_FOUND`
  are re-declared in ActivityErrorCode so the activity error map is
  exhaustive.
- Update schema carries no status/parent/type fields; the service
  rejects them from the raw body (ACT-R4, lead precedent).
- `ActivityDto.status` is derived (ACT-D1); the list DTO omits `body`.
- P2 (2026-11-30): new error code `CRM_ACTIVITY_IMMUTABLE_FIELD`
  (422) for PATCH changing leadId/opportunityId/type — SPEC §4 ACT-R4
  requires 422 but names no code; documented as the chosen code.
  Contracts build regenerated (no barrel/export changes); activity
  tests 11/11.
