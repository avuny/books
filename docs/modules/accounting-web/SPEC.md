# Accounting web: specification (DRAFT for owner review)

Items marked [DECISION] need the owner. Section 2 separates what was verified in the code from what is missing. Nothing here relies on a capability section 2.2 lists as missing without also naming the backend task that builds it.

## 1. Goals
1. A user with accounting rights can run the books from the browser: chart, mappings, manual journals, periods, opening balances, and the four reports.
2. The screens enforce the same rules the backend enforces and show its error codes in plain words (en and ar). The browser never decides a rule; it shows what the server decided.
3. Every number can be traced: report line to account ledger to journal entry to the source document that caused it.
4. Controls an accountant expects exist and are visible: posted entries are never edited, corrections are reversals, closed periods block postings, who did what and when is shown.
5. The repo structure, naming and test habits stay as they are.

## 2. Backend today
### 2.1 Verified (read in the code on dev ce8ea90)
| Area | Fact | Where |
|---|---|---|
| Routes | 22 routes under `/api/accounting/organizations/{orgId}/...`: accounts (list, create, get, update, delete), account-mappings (list, update), journal-entries (list, create, get, update, delete, post, reverse), opening-balances, periods (list, create, close), reports (general-ledger, trial-balance, profit-and-loss, balance-sheet) | `accounting/hono-routes/*.route.ts`, `accounting/SPEC.md` section 7 |
| Generated client | Orval hooks for all 22 already exist, 38 mentions in the generated index | `apps/web/src/api/index.ts` |
| Permissions | one resource `accounting` with `create`, `read`, `update`, `delete`. `read` opens every list and report. `create` covers manual drafts, posting, opening balances and periods. `update` covers edits, reversals, mappings and closing a period. System role Accountant has all four | route files, `packages/contracts/src/modules/registry.ts` |
| Journal lifecycle | DRAFT, then POSTED, then REVERSED (a reversal is a new POSTED entry linked by `reversalOfId`). Only DRAFT can be edited or deleted. Post re-validates and needs balance and an open period | `accounting/SPEC.md` 4.1 |
| Periods | create (no overlap), close. Posting into a closed period fails with `JOURNAL_ENTRY_PERIOD_CLOSED`. | `accounting.service.ts` `writeEntry`, `closePeriod` |
| Reports | General ledger (one account, running balance, paged), trial balance (as of a date, postable rows plus rolled up groups, `isBalanced`), profit and loss (from, to), balance sheet (as of, `isBalanced`, current period earnings computed) | `packages/contracts/src/accounting/schemas.ts` |
| Money | integer minor unit strings, 15 digits max, one organization currency | `ACCOUNTING_AMOUNT_REGEX` |
| Source link data | every journal carries `sourceType`, `sourceId` (the document row id), `sourceRef` (document number) | `JournalEntryListItemDtoSchema` |
| Automated postings wired today | 8 events: `sale_revenue` (sales invoice), `sale_cost` (sales delivery), `sale_return_revenue` (credit note), `goods_receipt` (purchase receipt), `supplier_invoice` (vendor bill), `customer_payment`, `supplier_payment`, `inventory_adjustment`, plus opening stock from the item workflow | `grep "event:"` in `*.service.ts` |
| Audit | events are recorded through `activityLog.record` (`accounting.journal_posted` and so on) | `ACCOUNTING_AUDIT_EVENTS` |

### 2.2 Missing or weak (each has a task in the plan)
| # | Gap | Why it matters to an accountant | Task |
|---|---|---|---|
| G1 | Journal line DTO has `accountId` only, no code or name | A journal screen with raw ids is unusable; resolving N accounts on the client is slow and racy | B1 |
| G2 | Opening balances have no source id, so the same list can be posted twice (`accounting/SPEC.md` section 10) | Double opening balances silently double the books | B2 |
| G3 | No way to reopen a closed period, no close pre-check. Close succeeds even with DRAFT entries dated in the period. A posting is also allowed when no period covers the date | Close is not a control if drafts can hide behind it and an undated gap stays open | B3 [DECISION] |
| G4 | No user facing audit read. The activity log module has no HTTP routes | Accountants need "who created, posted, reversed, when" on every entry and period | B4 |
| G5 | Trial balance is a cumulative as-of figure only. No period view with opening, movement, closing | Standard review of a month; also needed to compare with the P&L | B5 |
| G6 | P&L has one range, no comparison, no monthly columns | The main management report is a comparison | B6 |
| G7 | Balance sheet current period earnings is revenue minus expenses since the start of time. No year end close, so retained earnings never separates | Fine while the organization is in its first year, wrong later | B7 [DECISION] |
| G8 | General ledger is one account per call | Auditors ask for the whole ledger of a period | B8 |
| G9 | Posting permission is part of `create:accounting`: the person who drafts can post | No separation of duties for organizations that need it | D2 [DECISION] |
| G10 | Money formatting code exists twice (`sales-order-module/lib/format-money.ts`, `purchase-order-module/lib/format-money.ts`) | The accounting screens and the dashboard need the same one | W0 |
| G11 | The only accounting caller on the sales return side is the sales credit note: `sales-credit-note.service.ts` (line 157) posts `sale_return_revenue` with settlement `receivable` (revenue and tax reversed against receivables). No sales return document that moves stock back exists, and the template `sale_return_inventory` (stock and cost of goods back) has no caller. `supplier_return`, `purchase_invoice`, `landed_cost`, `customer_advance` and `supplier_advance` templates also have no caller. Cost of goods sold for a credit note is therefore never reversed | Reports will show credit notes without any cost side until a return module posts it. Not an accounting web task: show it as a known limit in help text and track it with the owners of returns (#206 purchase return is Bot-003's) | note |
| G12 | `accounting/SPEC.md` section 10 still says no module calls `postBusinessEvent` | Stale: eight callers exist | B9 (docs) |

Verified for control accounts: a manual journal line is checked only for account exists in the organization, active, and allows posting (`checkPostable`, called from the line validation in `accounting.service.ts`). Nothing stops or warns on a manual line to a mapped account such as Accounts Receivable, Accounts Payable or Inventory, and the AR and AP sub-ledger reports would then disagree with the ledger (the reconciliation reports exist for that). Professional systems block or warn. See D3.

## 3. Information architecture
Web routes (TanStack file routes under `apps/web/src/routes/organization/$orgId/accounting/`):

| Route | Screen |
|---|---|
| `accounting/` | Accounting home: period status, unposted drafts count, links. No numbers that need `read:accounting` beyond what the page already requires |
| `accounting/accounts/` | Chart of accounts (tree and table) |
| `accounting/accounts/$accountId` | Account detail with its ledger (general ledger report for this account) |
| `accounting/mappings` | Posting roles (37 keys) with the mapped account and a warning for a missing one |
| `accounting/journals/` | Journal list with filters |
| `accounting/journals/new` | New manual journal (draft) |
| `accounting/journals/$entryId` | Journal detail, edit (draft only), post, reverse, history |
| `accounting/periods` | Periods list, create, close |
| `accounting/opening-balances` | One time wizard |
| `accounting/reports/trial-balance`, `general-ledger`, `profit-and-loss`, `balance-sheet` | Reports |

Sidebar: the registry already maps module `accounting` to path `/accounting` (`registry.ts`). Phase W0 removes `accounting` from `OPTIONS_WITHOUT_WEB_PAGE` in the same PR that ships the home page, so the link never opens a "not found".

Feature folder: `apps/web/src/features/accounting-module/` with `lib/`, `components/`, `accounts/`, `journals/`, `periods/`, `reports/`, `accounting-api.ts`, `types.ts`, `index.ts` (layering rule in `.agents/rules/00-architecture.md`: lib has no API, components have no API or i18n, views are pure, containers hold the glue; public surface exports components and types only).

i18n: the contracts `accounting` locales exist; add UI strings under a `ui` key in both `en` and `ar` with a parity test (pattern: `vendor-bill` `ui.reports.open`).

## 4. Screens
For every screen: loading skeleton, empty state, error with retry, permission denied state, and RTL and dark mode checks (tokens only, logical properties).

### 4.1 Chart of accounts
Tree by `parentId` with code, name, type, normal balance, active, posting flag and a system badge. Search (`search`), type and active filters use the list query (offset paginated; the tree view loads all pages up to the max page size and groups on the client; if a chart exceeds that, show the table view and say so). Create and edit forms mirror `CreateAccountSchema` and `UpdateAccountSchema`. Actions are shown only when the caller has the permission, and the server rules are shown, not re-implemented: system accounts cannot be moved or deleted, an account with children, lines or a mapping cannot be deleted or deactivated, `type` and `normalBalance` are read only after creation (`ACCOUNT_*` errors). Balances on this screen come from one trial balance call (`asOf` today), never one call per account.

### 4.2 Mappings
Table of the 37 keys (`ACCOUNT_MAPPING_KEYS`) grouped by purpose, mapped account code and name, and a red state for any key without a usable account. Change opens an account picker limited to postable, active accounts of an allowed type; the server error `ACCOUNT_MAPPING_INVALID` is shown if it still fails. A warning banner on the accounting home lists missing mappings, because a missing mapping stops sales and purchasing postings.

### 4.3 Journals
List: number, date, description, status chip, source (type and number, linked, see 6), totals, filters `status`, `from`, `to`, `sourceType`, `accountId`, `search`. A draft is visually distinct; a reversed entry shows its reversing entry, and a reversal shows the original.
Editor (new and draft edit): date, description, lines grid with account combobox (postable accounts only), debit and credit (one side per line), a running difference, and a post button disabled until balanced. Amount input uses the shared money input; amounts are sent as minor unit strings. 2 to 500 lines. Save draft and post are separate actions. Posting shows the period rule result.
Detail: header, lines with account code and name (B1), status timeline from the audit read (B4), reverse dialog (date, reason; creates a new entry and navigates to it). Posted and reversed entries have no edit or delete controls at all.

### 4.4 Periods
List with status, create dialog (name, dates, overlap error shown), close action with a confirmation that lists what the pre-check found (B3): drafts dated in the period and the first gap. Close is final unless B3 adds reopen [DECISION D4].

### 4.5 Opening balances
A wizard used once: pick a date, enter debit balances on assets and credit on liabilities and equity (revenue and expense not allowed), see the computed Opening Balance Equity line, post. It first asks the status endpoint (B2) and shows "already posted on <date> by <user>" instead of the form when done.

### 4.6 Reports
Shared toolbar: date or as-of picker, apply, print view, CSV export of the loaded rows (client side, same numbers as the screen). Amounts right aligned, tabular figures, negative numbers with a minus sign and not color alone, totals row, an `isBalanced` indicator that explains itself ("Debits equal credits") and an error state if false (this should never happen; show the difference).
- Trial balance: rows by type with the groups roll up toggle, includeZero toggle. After B5 a period mode adds opening, movement, closing.
- General ledger: account picker, range, paged lines with running balance, opening and closing balance of the whole range, each line links to its journal (and source, see 6). After B8 an "all accounts" mode.
- Profit and loss: revenue, net revenue, cost of goods sold, gross profit, operating expenses, net profit. After B6, comparison column and monthly columns.
- Balance sheet: sections as returned, `currentPeriodEarnings` line explained with a tooltip, `isBalanced`.
Every report row links to the account ledger for the same range.

## 5. Permissions and financial data boundaries
1. The server decides. The web uses `useResourceAbilities` (`features/lib/permissions`) only to hide controls, exactly as `.agents/rules/60-rbac.md` says.
2. Without `read:accounting` the user gets no accounting route content, no sidebar item (already filtered by the sidebar service) and the direct URL shows the permission denied state from the 403.
3. A user with `read:accounting` sees all accounts, all journals and all reports of the organization. There is no per account or per report permission today, and scoped grants are not available (`scopable` false). The spec does not invent partial views. [DECISION D1: keep one `read` for everything, or split report access from journal access].
4. Writing needs the matching action. Buttons: create account, draft, post, period, opening balances need `create`; edit, reverse, mapping, close need `update`; delete needs `delete`.
5. The dashboard shows ledger figures (income, expenses, profit, cash, stock value) only to `read:accounting` holders (dashboard spec 4 and 5.4); the accounting screens must not weaken that: no accounting number may be added to a page or API that a user without `read:accounting` can open.
6. Journal descriptions and source references can contain customer or supplier names. They are visible only on screens that need `read:accounting`; do not reuse them in any widget or list that a sales or purchasing role opens.
7. No client side cache of report data between organizations or users: query keys include `orgId`; sign out clears the query cache.
8. Never log amounts or descriptions to the browser console or analytics.

## 6. Source drill through
Map `sourceType` to the existing document page, using only existing routes:
| sourceType | Document | Web route (existing feature) |
|---|---|---|
| `sale_revenue` | sales invoice | `sales-invoices/$invoiceId` |
| `sale_cost` | sales delivery | no web page on dev (no `sales-deliveries` route): show the number as text |
| `sale_return_revenue` | sales credit note | `sales-credit-notes/...` |
| `goods_receipt` | purchase receipt | no web page on dev (no purchase receipt route): show the number as text |
| `supplier_invoice` | vendor bill | `vendor-bills/$billId` |
| `customer_payment`, `supplier_payment` | payments | `customer-payments`, `vendor-payments` |
| `inventory_adjustment` | inventory adjustment | `inventory-adjustments/...` |
| `opening_balances`, `item_opening` | none | show the label only |
The link is shown only when the caller has the target's read permission (`useResourceAbilities`), because the target page and API enforce it again. Routes that do not exist on dev are marked above; link them when their pages ship. The mapping lives in one `lib/source-links.ts` with a unit test that every `ACCOUNTING_SOURCE_TYPES` value is handled. Task: verify each row's `sourceId` is the id that the target route takes (the services pass `current.row.id`, read at `sales-invoice.service.ts:449`, `sales-delivery.service.ts:344`, `vendor-bill.service.ts:402`; confirm the rest while building).

## 7. Accounting controls the UI must make visible
- Posted entries have no edit or delete controls; the only correction is Reverse, which creates a visible linked entry.
- A reversed entry cannot be reversed again; a reversal cannot be reversed (hide the action, still show the server error if called).
- Closing a period needs a confirmation that names what it blocks.
- Every entry shows created by, posted by, and the posting time (fields exist: `createdBy`, `postedBy`, `postedAt`). Names come from the user lookup the organization user module offers; if only ids are returned, B4 adds names.
- Automated entries are labeled with their source and cannot be edited by hand (they are POSTED from creation).
- Amounts are never shown as floats. Use the shared formatter over BigInt minor units with the organization currency's digits.
- Dates are business dates in the organization timezone; the UI never converts a date to the browser timezone.

## 8. Overlap with the dashboard
Verified overlap and the rule for each:
| Item | Dashboard | Accounting web | Rule |
|---|---|---|---|
| Report data | W1 to W4, W10, W13 call the same report services as the four report routes | owns the report pages | The dashboard calls server services, never these web screens. Every dashboard money card drills down to the matching accounting report page (dashboard SPEC 5.1 rule 7), so the route names in section 3 are a contract. Do not rename them without telling the dashboard work (issue #219) |
| Money formatting | needs it | needs it | One shared formatter, built in W0 under `apps/web/src/features/lib/money/` and used by both. Whoever lands first creates it; the other imports it. Do not copy a third version |
| Range and date picker | range tabs and compare toggle | date pickers on reports | Build the picker once in `features/lib` if both need it; otherwise keep them separate |
| Tokens | adds `--positive` in `globals.css` (dashboard P4) | uses `--destructive` and the positive token for debit and credit styling | Do not hardcode colors; if `--positive` is not on `dev` yet, use neutral text and a sign |
| Sidebar and index route | replaces `organization/$orgId/index.tsx` content | adds `accounting/` routes and flips the sidebar flag | Different files; both edit `apps/web/src/i18n/resources.ts`, so rebase before merging |
| `docs/features/REGISTRY.md` | row exists | row exists | Each PR edits only its own row |
| Permission rule | omit, never zero | deny state | Same: show a denied state, never a zero |
Nothing in the dashboard server code is touched by accounting work, except that if B5 or B6 change a report response shape, the dashboard P2 widgets (issue #217) read those services, so keep changes additive (new optional fields and params, no renamed or removed fields).

## 9. Owner decisions (gates)
Each item changes who may post or how the books close. None is decided. The local agent must not build the changed behavior until the owner answers; it may build everything marked "safe meanwhile".

| ID | Question | Behavior today (verified) | Recommendation | Safe meanwhile | Blocked until answered |
|---|---|---|---|---|---|
| D1 | One `read:accounting` for all screens, or split reports from journals? | One permission opens everything | Keep one (simplest, matches dashboard rule) | all phases | a split changes the permission catalog and roles |
| D2 | Separate posting authority (maker-checker): add `post:accounting`? | `create:accounting` drafts and posts; `update:accounting` reverses | Keep today's rule for now; add the split when the organization has two accountants | W0 to W4 using today's keys | adding any permission key, changing role seeds, hiding Post from drafters |
| D3 | Manual journals to control accounts (AR, AP, inventory, GRNI) | Allowed, no warning | Warn in the editor (client side hint from the mapping list), block later only if the owner says so | editor with a non blocking hint | a server rule that rejects such lines |
| D4 | Reopen a closed period? | Not possible; close is final | Never reopen; corrections go in the next open period by a dated reversal | W3 without a reopen route | `POST /periods/{id}/reopen` (B3 part 2) |
| D5 | Year end closing entry | None; earnings computed since the start of time | Keep computed for the first year; write a proposal before code | all phases | B7 |
| D6 | Require an accounting period before any posting | Posting works with no period | Keep today's rule; show a warning on the home page when today is not covered | all phases | any change that makes post or automated posting fail without a period (it would break sales and purchasing postings) |
| D7 | Arabic digits | Latin by default (dashboard D5) | Latin | all phases | none |

Phases that can proceed without any answer: W0, W1, W2 (with D3 as a hint only), W3 (opening balance guard B2 and the close check B3 part 1, which only reads), W4. Only W5's B7 and the D2, D4 and D6 changes wait.
