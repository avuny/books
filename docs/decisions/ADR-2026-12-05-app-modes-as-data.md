# ADR: App Modes and dashboard widgets are configured data

| | |
|---|---|
| Status | **Proposed**. Draft pending Khaled's answers to Q1-Q4 below. No bot builds on it until accepted. |
| Date | 2026-12-05 |
| Owner decision | Khaled, WhatsApp 2026-12-05 01:00 (relayed by Main, wamid ending ...QTUxQTUxOTNCMkU4MjEzNzU4NUNCODE2ODAwMzVFOA): modes are configured in the admin area (which module belongs to which mode, create and delete modes), dashboard widgets are configured per mode, and an "ERP" mode with all modules and widgets can exist. |
| Replaces | App Modes SPEC v1.0 section 6 (code-only registry of 7 modes) and the "dashboard is not a mode" line in section 1.2. |

## Context

On `dev`, modes, sections and destinations are one code constant (`APP_MODES` in `packages/contracts/src/modes/registry.ts`), and mode ids are a `z.enum` (`MODE_IDS`). Roles grant `access:mode` by mode id. The navigation resolver and `navigation.service.ts` already accept an injected mode list. The dashboard has a fixed widget set.

## Decision (proposed)

1. **Two layers.**
   - Destination catalog stays in code: destination id, module, route, `permissionKeys`, readiness, offline kind. A page must exist in code and its permissions come from `MODULES`.
   - Modes are data: mode, its sections, and which catalog destinations it lists (a destination may be in several modes).
2. **Dashboard widgets**: the widget catalog stays in code (widget id, data source, permission keys). Which widgets a mode shows, order and size, is data.
3. **System modes** (the current seven plus `erp`) are seeded by migration. They can be edited and hidden, never deleted. **Custom modes** can be created, edited and deleted.
4. **`erp` mode** lists every released destination and every widget. It is the fallback mode.
5. **Authority is unchanged.** A mode only chooses what is shown. The server filters every destination and widget by entitlement and permission. A mode never grants anything. `access:mode` still decides which modes a member may select. Editing modes needs a new permission `manage:app-mode`, audited.
6. **Scope**: per organization, seeded from platform defaults when the organization is created, with a "reset to defaults" action. (Draft pick, Q2.)
7. **Ids**: mode ids are stable slugs, never reused. Deleted ids go to a retired list so old role statements and stored selections stay recognisable. Deleting a custom mode removes or flags `access:mode` statements naming it in the same transaction, and members whose selected mode was deleted fall back to `erp`.

## Consequences

- `ModeIdSchema` becomes a slug schema, validated against the mode table on the server. `permission-catalog.ts` stops checking a constant.
- `modeAccessRows`, role-editor Mode Access rows, the backfill and system-role grants read modes from data or the API, not `APP_MODES`.
- Navigation API gains a loader (org modes) in front of the existing resolver. Response shape stays.
- Web shell, mobile shell and POS workspace consume the API only. They must not import `APP_MODES` for mode lists.
- New migration for `app_mode`, `app_mode_section`, `app_mode_destination`, `app_mode_widget`, retired ids. Append-only, next free number at merge time.
- Cache and invalidation (SPEC 7.4) must include mode edits.

## Open questions for the owner (draft pick in brackets)

1. "Admin app": organization admin Settings in the main web app, or the platform admin app (`apps/platform-web`)? [org admin Settings in the main web app; platform-web edits only the seeded defaults]
2. Per organization or one set for all? [per organization]
3. Can admins edit and hide built-in modes, or only add? [edit and hide, no delete]
4. A deleted mode's members fall back to `erp`? [yes]
