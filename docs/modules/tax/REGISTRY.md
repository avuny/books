# Tax registry changes

Status: Proposed. Names are proposals until Phase 0 confirms them against the repo formats (same method as the HR REGISTRY.md).

| File | Change |
|---|---|
| `packages/contracts/src/modules/product-modules.ts` | Add `tax` to `PRODUCT_MODULE_KEYS` and `PRODUCT_MODULES`: label Tax / الضرائب, `dependsOn: ["core"]`, `softDependsOn`: accounting (posting, refused with a code when off), sales and purchasing (consumers). `switchable: true`, `defaultOn: true` for new organizations (D-TAX-9), `showLocked: true`, `plannedModules` listing resources until built |
| `packages/contracts/src/modules/registry.ts` | `MODULES` entries below. Sidebar item under the accounting or settings group (D-TAX-7) with `requiresModuleEnabled: true`, path `/tax` |
| `packages/contracts/src/role/locales/en.json`, `ar.json` | Resource and action labels |
| `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` | `sidebarOptionResources` line for `tax_code` |
| `apps/server/src/api/routes.ts` | Mount `/tax` |
| `packages/contracts/src/accounting/constants.ts` and accounting module | New mapping keys, default accounts, event changes (ACCOUNTING.md) |
| `packages/contracts/src/modules/catalog.test.ts` and module-deps test | New module and edges |
| `docs/modules/saas-architecture/FEATURES-SPEC.md` | Replace `feature.tax_rates` row by the product module gate (D-TAX-9) |

## Resources and permissions
| Resource | Actions (all `permission: true`) | Events (`<resource>.<event>`) |
|---|---|---|
| `tax_code` | list, create, read, update, delete (draft only), `signoff` | created, updated, deleted, signed_off, activated, deactivated |
| `tax_rate` | list, create, read | created (rates are never updated) |
| `tax_group` | list, create, read, update, delete | created, updated, deleted |
| `tax_rule` | list, create, read, update, delete | created, updated, deleted |
| `tax_class` | list, create, read, update, delete | created, updated, deleted |
| `tax_party_profile` | list, create, read, update, delete | created, updated, deleted |
| `tax_bracket_set` | list, create, read, update, signoff | created, updated, signed_off |
| `tax_policy` | read, update | updated |
| `tax_report` | read (per report key) | none |

Calculation preview needs `read:tax_code`. The document modules need no new permission to use a code, they only need their own document permissions, and the server resolves tax internally.

## Domain events (platform spec section 10, reserved until a bus exists)
`tax.rate.changed` (consumers: sales and purchasing refresh default code caches), `tax.code.deactivated`. Posting is by direct service call (X2), not by event.

## Feature gate
Product module `tax`. When off: documents use the legacy rate field (T1), the sidebar item and API return the standard module-off response, and payroll income tax is unavailable (HR payroll depends softly on `tax`, D-TAX-12).
