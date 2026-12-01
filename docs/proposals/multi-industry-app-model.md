# Multi-industry app model: one backend, industry profiles, build flavors

Status: Proposal, docs only, nothing applied. Requested by Khaled (2026-12-01). Open items are listed in section 9 and are not decided here. An industry suite list will be added later (section 10).

Builds on [`docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md`](../modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md), which already defines product modules, entitlements, activation and "industry presets". This proposal makes the preset a typed, versioned **industry profile** and adds how apps are built and launched per industry. Where the two differ, the platform doc stays the base until this is accepted.

## 1. Problem
The product should be sold and shipped as separate apps per industry (a dental app, a gym app, a retail app, a general ERP) without forking code or running separate backends. Today there is no typed profile that says what an industry app looks like (suites, sidebar order, words, widgets, roles, chart of accounts), no rule for who decides it (client or server), and no plan for mobile flavors or landing pages.

## 2. Principles
- One backend, one database, one codebase. About 90 percent of the code is shared. An industry app is configuration plus a few industry suites, not a fork.
- The server is the authority. The organization's profile lives in the database and the server trusts only that. A client-supplied industry value (build constant, landing page parameter) is a hint used at signup, never an authorization input.
- `general` is a first-class profile: no industry, any suites and modules enabled through features. It is not a leftover default.
- Layer rules: industry suites depend on business suites, business suites depend on the platform. Never the reverse, never industry to industry. Extension happens through events and hooks, not by forking core code.

## 3. Industry profile (contracts)
A profile is typed data in `packages/contracts` (path proposed: `packages/contracts/src/industry/`), versioned, validated by a schema, and read by server, web, mobile and the landing pages.

| Field | Meaning |
|---|---|
| `id` | Stable key (`general`, `retail`, `clinic`, `dental`, ...) |
| `version` | Integer, bumped when the profile changes |
| `parentId` | Optional, for nested types (section 7) |
| `enabledSuites` / `enabledModules` | Product modules turned on at provisioning, through the existing feature and entitlement mechanism, never a second gate |
| `sidebar` | Group order, grouping, hidden items, pinned items. Presentation only, permissions still decide access |
| `terminology` | Map from a core term to the industry word, en and ar (for example customer to patient, item to service). Labels only, no API or field renames |
| `dashboardWidgets` | Default widget set and order, from the dashboard widget registry |
| `defaultRoles` | Role templates with permission sets, seeded as editable data |
| `chartOfAccounts` | Template id for the starting chart and account mappings |
| `seedTemplates` | Starter data (units, categories, tax classes, document numbering, payment terms), idempotent by key |
| `appMeta` | For app builds: display name, default locale, icon set reference. Native fields live in the build config (section 5) |

Rules: a profile contains no secrets and no code. Applying a profile writes ordinary organization data (features, roles, settings, seeds), and everything it writes is editable afterwards. A profile never grants an entitlement the plan does not include.

## 4. Where the profile is stored and trusted
- Organization row stores `industry_profile_id` and `industry_profile_version` (column names proposed). Set once at provisioning by the server and changed only by an explicit admin action.
- Every client asks the server for the effective profile after login (a read endpoint returns profile, enabled suites, terminology). The client never computes it from its build constants.
- Signup receives an `industryType` from the landing page or app build. The server validates it against known profile ids, checks it is allowed for that origin (D-IND-5), and applies it. Unknown or disallowed values fall back to `general` or are refused (D-IND-6).
- Runtime profile check after login: if the app build's default profile does not match the organization's stored profile, the app does not guess. It shows the allowed behavior chosen in D-IND-4 (open as `general`, show a mismatch notice, or block).
- Changing profile later never deletes data. It changes what is enabled and shown, and follows the module lifecycle rules for disabling.
- Tenant isolation is unchanged. The profile is organization data like any other setting.

## 5. Build flavors and landing pages
- **Mobile (Expo, React Native):** one codebase, flavors chosen at build time by `APP_TYPE`. Each flavor sets name, bundle id and package name, icon and splash, and a default profile id (used only for signup and first-run copy). Store listings and signing are per flavor. The runtime check in section 4 still applies. Build config lives in `apps/mobile` (app config and EAS profiles).
- **Web:** one web app. Industry domains or subpaths can carry a default profile hint, resolved server-side where possible.
- **Landing pages per domain:** each domain's landing site passes `INDUSTRY_TYPE` into the signup call. Landing content is separate from the product app and can be generated from the profile's terminology and widget list.
- Tooling: a CI job builds every flavor, and a check fails if a flavor references an unknown profile id.

## 6. Layer rules and enforcement
- Order: industry, then business suites, then platform. A lower layer never imports a higher one.
- No industry to industry dependency. Shared behavior moves down into a business suite or a shared contract.
- Extension points are domain events and registered hooks (the registry, widget registry, posting through accounting). An industry suite may add its own tables linked to shared records, never alter core tables for itself.
- CI enforcement (proposal): a dependency check over the module manifests and an import-boundary lint, failing the build on a reverse or sideways dependency. Existing product module `dependsOn` data is the source.
- No fork rule: a profile or a suite that needs a core behavior change goes through a core PR that benefits every profile.

## 7. Nested types
A specialty under an industry (dental under clinic, for example) is a profile with `parentId`, or a seed template layered over the parent profile, not a new app architecture. A child inherits the parent's suites, roles and terminology and overrides or adds fields. Resolution is deterministic (child over parent) and the effective profile is computed on the server. Depth limit and whether a child can add suites are open (D-IND-7).

## 8. Cost and risks
- Contracts schema, a profile registry, an organization column, a profile read endpoint, provisioning that applies a profile idempotently, and the web and mobile shell reading the effective profile.
- Mobile flavors multiply store listings, signing and release work even though the code is shared.
- Terminology maps can drift from translations. Use the locale parity tests.
- Risk of profile sprawl. Keep profiles small and data-only.
- The currency module (Bot-002) and chart-of-accounts templates interact: a chart template must work with the currency model once it lands. Declared as a dependency only.

## 9. Open decisions (all OPEN, Khaled decides)
| ID | Decision |
|---|---|
| D-IND-1 | Profile storage format: typed TypeScript in contracts only, or a database-editable table later (platform admin) |
| D-IND-2 | Profile id naming and the first set of profiles to ship |
| D-IND-3 | Who may change an organization's profile after provisioning (owner, platform admin only) |
| D-IND-4 | Behavior when the app flavor and the stored profile mismatch (open as general, notice, block) |
| D-IND-5 | Which origins may set which `industryType` at signup |
| D-IND-6 | Unknown or disallowed `industryType`: fall back to `general` or refuse |
| D-IND-7 | Nested type depth and whether a child profile may add suites |
| D-IND-8 | Terminology scope: labels only, or also document and print titles |
| D-IND-9 | Chart of accounts templates: per profile, per country, or both |
| D-IND-10 | Mobile flavors: which ones to build first, store account ownership |
| D-IND-11 | Does a profile change count as a versioned migration of organization data |
| D-IND-12 | Pricing and entitlement packaging per industry app, if any |
| D-IND-13 | Owner for this work (no bot assigned) |

## 10. Industry suite list
To be added by Khaled. This file gets a section listing each industry suite with its profile id, enabled modules and nested types once he sends it. Nothing in this proposal assumes the list.
