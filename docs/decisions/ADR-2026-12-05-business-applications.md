
# ADR: Business Applications compose code-seeded modules into edition-driven workspaces

| | |
|---|---|
| Status | Proposed — owner review required before implementation |
| Date | 2026-12-05 |
| Owner | Khaled |
| Replaces | Per-organization custom-mode proposal in PR #728 and fixed runtime mode assumptions where stated |
| Related | Business Applications SPEC; Modular Multi-Industry Platform; SaaS architecture |

## Context

The repository distinguishes resource modules (MODULES) from commercial product modules (PRODUCT_MODULES). It also has a fixed APP_MODES registry, dashboard widget definitions, virtual access:mode permission and platform-admin registry/sidebar override screens.

The product direction is broader than editing an organization's fixed sidebar. Avuny should serve General Business and industry apps such as Gym Management and Dental Clinic Management, each composed from real code-owned business capabilities and its own App Modes.

The existing Modular Multi-Industry Platform proposal allows one organization to combine general and industry capabilities. Business Applications adds an application-composition/navigation layer; it does not replace that domain architecture.

## Decision (proposed)

1. Business Application is a platform-defined composition: General Business, Gym Management, Dental Clinic Management, etc.
2. Application Modules are code/seed-owned entries for real navigable capabilities. They reference existing resource modules, routes, permissions, entitlement ownership and platform readiness. They are distinct from MODULES and PRODUCT_MODULES.
3. Module/widget catalogs are seed-owned snapshots. A deterministic seed sync creates a new immutable snapshot when code changes and retires removed keys safely. Seeds never edit Business Application drafts, versions, modes, sections, assignments or org assignments.
4. SaaS platform administrators configure drafts, modes, sections, module/widget assignments, preview and publish immutable versions. Tenant mode design is future scope, not V1.
5. An organization may have multiple assigned Business Applications with exactly one primary. Effective modes are the union; primary application determines fallback.
6. Application inclusion is independent of plan entitlements and resource permissions. Every destination/widget also needs readiness, entitlement and user permission.
7. Modes remain navigation-only. They never authorize APIs, records, sync, branch, warehouse, register, payment or sensitive data.
8. Published versions are immutable. Edits clone to drafts; organization rollout is previewed, explicit, audited and reversible.
9. access:mode becomes organization-aware. Server validates concrete mode IDs against target org's assigned published modes. Global system roles remain global; they never receive org-specific mode rows.
10. Widget identities/handlers/permissions stay code-owned; per-mode assignments/order/size belong to published Business Application versions.

## Data model direction

- Immutable seed-owned application catalog snapshots and entries.
- Stable platform-owned Business Applications.
- Draft/published/retired application versions with catalog snapshot ref.
- Stable app-owned mode identities and per-version mode config.
- Per-version sidebar sections, app-module assignments and widget assignments.
- Organization app assignments with published version pin and primary flag.
- Existing role_permissions retains access:mode; concrete IDs validated against org-assigned modes.

Exact schema/constraints/indexes/routes are finalized after P0 audit. No placeholder Gym/Dental module is made selectable.

## Consequences

- Fixed APP_MODES is migration input, not permanent runtime source for org modes.
- PRs #639, #645, #646 and #648 are foundations to reuse.
- Platform admin gains Business Applications UI/API and separate platform permissions/audit.
- Tenant API resolves assigned versions and filters by readiness, entitlement, mode access and resource permission.
- Web/mobile consume the resolved API. Tenant mode designer is out of V1.
- Industry presets remain onboarding recommendations, not applications, entitlements or permissions.
- Unimplemented Gym/Dental modules remain unavailable until their domain implementation and tests exist.

## Open owner decisions

| ID | Question | Recommended default |
|---|---|---|
| BA-D1 | Existing org initial application | General Business via reviewed reversible backfill |
| BA-D2 | Multiple applications per org | Yes, one primary |
| BA-D3 | Who edits modes in V1? | SaaS platform admin only |
| BA-D4 | Does app inclusion grant entitlement? | No |
| BA-D5 | Viewer discovery of dynamic modes | Navigation-only all-mode policy; resource permissions filter every entry; verify before P4 |
| BA-D6 | Code retires a referenced module | Preserve history, flag unavailable and repair in new version |
| BA-D7 | Initial General Business composition | Confirm from current route/readiness audit |
| BA-D8 | Gym/Dental keys/routes | Owned by their domain specs after implementation planning |

---

End of ADR.
