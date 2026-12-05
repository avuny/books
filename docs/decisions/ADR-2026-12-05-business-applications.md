
# ADR: Business Applications compose code-seeded modules into edition-driven workspaces

| | |
|---|---|
| Status | Proposed — owner review required before implementation |
| Date | 2026-12-05 |
| Owner | Khaled |
| Replaces | Per-organization custom-mode proposal in PR #728 and fixed runtime mode assumptions where stated |
| Related | Business Applications SPEC; [Product suites vs sidebar sections ADR](./ADR-2026-12-06-product-suites-vs-sidebar-sections.md); Modular Multi-Industry Platform; SaaS architecture |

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

## Owner decisions

Recorded 2026-12-05 from the owner's WhatsApp message (wamid.HBgMMjAxMTI4NjYzNjYzFQIAEhggQUMzRDAwNzExMzAxMjMwNzc4NjI0NDE3QTM1MjNENzEA), comment 7434701932 on #737. This table is the single ID space; `PROGRESS.md` uses the same IDs.

| ID | Decision | Status |
|---|---|---|
| BA-D1 | Existing organizations are backfilled to General Business with an idempotent, reversible migration: dry-run report first, rollback path, and never overwrite existing organization configuration. | Settled |
| BA-D2 | An organization may hold multiple Business Applications with exactly one primary; the rule is enforced at database/service level, not only in the UI. | Settled |
| BA-D3 | Modes are configured by the SaaS platform administrator in V1. Catalog definitions and technical readiness are code-owned; admin configuration and published compositions are persisted separately. Tenant mode designer stays out of V1. | Settled |
| BA-D4 | Including a module in a Business Application grants no entitlement, subscription feature or permission. | Settled |
| BA-D5 | `access:mode` is a navigation/workspace access capability only. It grants no data or API access; destinations are filtered by the user's permissions and entitlements and every API enforces its own authorization. The viewer all-mode discovery check is tracked as BA-OPEN-1. | Settled |
| BA-D6 | Published application/module identities and historical published versions are never hard-deleted and their IDs are never reused. Capabilities are removed through new versions; old identities are retired or archived. | Settled |
| BA-D7 | General Business includes only modules whose routes and functionality are genuinely implemented and ready. Placeholders are not exposed as working features. | Settled |
| BA-D8 | Gym, Dental and other industries are deferred until their domain functionality is designed and implemented. No artificial industry modules. | Settled |
| BA-D9 | Resource modules, product modules and application modules are distinct registries. | Settled |
| BA-D10 | Global system roles stay global: no tenant-specific mode statements on shared role rows. Editing unrelated permissions preserves historical role statements, and newly assigned invalid or unassigned mode IDs are rejected. | Settled |
| BA-D11 | Code catalog updates and reseeding never silently overwrite admin-created configurations, assignments or published versions. | Settled |

Unsettled implementation work is listed in [DECISIONS-OPEN.md](../modules/business-applications/DECISIONS-OPEN.md); none of it reopens the decisions above.

---

End of ADR.
