# Organization detail: usage beside limits (A4-01, slice 1 of #154)

Four captures of `/organizations/:orgId` after the usage counters landed:

| File | Viewport | Theme |
| --- | --- | --- |
| `org-detail-desktop-light.png` | 1440x1000 | light |
| `org-detail-desktop-dark.png` | 1440x1000 | dark |
| `org-detail-narrow-light.png` | 430x1000 | light |
| `org-detail-narrow-dark.png` | 430x1000 | dark |

English only: the admin app is English by decision Q22.

**What to look at**: the "Resolved limits" block. Each limit shows its resolved value, then the counter in muted text:

- `limit.users = 20  6 used` (the counter is active organization users)
- `limit.storage_bytes = 5368709120  734003200 used` (ledger total)
- `limit.sales_invoices_per_month = 1000  128 used in 2026-12` (ledger, organization month)
- `limit.attachment_max_bytes = 10485760  cap only, no counter` (a cap, not a total, so no counter)

At 430px the muted counter wraps under the value; nothing overlaps or clips.

**How they were made**: `pnpm --filter @avuny/platform-web api:generate && build`, the `dist` served statically, and Playwright intercepting the platform API at `http://localhost:8788/api/**` with two fixtures: `GET /api/platform-auth/me` (a support admin) and `GET /api/platform-organizations/:id` (Nile Trading Co., Pro plan, six members, one override, one monthly counter, one storage counter and one cap). The theme comes from `localStorage["vite-ui-theme"]`. No real backend was involved, so these show layout and copy, not live data.
