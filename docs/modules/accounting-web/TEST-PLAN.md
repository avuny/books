# Test plan: accounting web

Runs in CI (`docs/TESTING.md`). Cheapest layer that catches the bug.

## Unit (web `lib/*.test.ts`, server `*.spec.ts`)
- Money formatter and input: BigInt minor units, 0, 2 and 3 decimal currencies, negatives, 15 digit maximum, no float anywhere, en and ar.
- Journal helper: difference as BigInt, one side per line, 2 to 500 lines.
- `lib/source-links.ts`: every `ACCOUNTING_SOURCE_TYPES` value maps to a link or to plain text; the link needs the target's read permission.
- CSV builder: quotes, commas, newlines, minus signs.
- Locale parity for the `ui` strings (pattern of `locales.test.ts` in contracts).
- Server: each backend task B1 to B8 has service spec tests as listed in the plan.

## Route integration (real Postgres)
| Test | Covers |
|---|---|
| B1 lines carry code and name; another organization's account id never appears | AC3 |
| B2 second opening balance post is rejected; concurrent posts leave one entry | AC7 |
| B3 close check lists drafts in range; reopen rules (if D4) | AC8 |
| B4 history returns events in order and only for the organization | AC6 |
| B5, B6, B8 additive params: old calls return the same body; new params add fields; totals reconcile | AC10, AC11 |
| 403 without `read:accounting` on every new route; 403 for write routes without the matching action | AC2 |

## Web e2e (`apps/web/e2e/specs`)
Owner journey: create account, draft journal, post, reverse, close a period, run the four reports. Accountant role journey. A sales clerk (no `read:accounting`): no sidebar item, denied state at each URL. Widths 360, 768, 1280; light and dark; en and ar. Screenshots kept as artifacts.

## Acceptance criteria
1. Sidebar item and home page appear only with `read:accounting`; the direct URL shows the denied state otherwise.
2. Every new backend route enforces its permission and the organization boundary (two organization test).
3. Journal screens show account code and name for every line.
4. A posted entry shows no edit or delete control; Reverse creates a linked entry and both entries show the link.
5. A draft cannot be posted unbalanced or into a closed period, and the screen shows the server's message in the active language.
6. Entry history shows who created, posted and reversed, and when.
7. Opening balances can be posted once; the wizard shows the done state afterwards.
8. Closing a period warns about drafts in it before the user confirms.
9. Report screens match the report routes for the same parameters; trial balance and balance sheet show `isBalanced`.
10. Trial balance period mode: opening plus movement equals closing for every row.
11. Profit and loss comparison and monthly columns add up to the range total.
12. Reports reachable by link from every dashboard money card route name in SPEC 3 without renaming.
13. No horizontal scroll at 360px except inside a table container; en and ar mirror correctly; dark mode uses tokens only.
14. Typecheck, lint, unit, integration and e2e pass in CI.
