# Organization detail: subscription timeline (A4-01b, slice 2 of #154)

Four captures of `/organizations/:orgId` after the timeline landed:

| File | Viewport | Theme |
| --- | --- | --- |
| `org-timeline-desktop-light.png` | 1440x1000 | light |
| `org-timeline-desktop-dark.png` | 1440x1000 | dark |
| `org-timeline-narrow-light.png` | 430x1000 | light |
| `org-timeline-narrow-dark.png` | 430x1000 | dark |

English only: the admin app is English by decision Q22.

**What to look at**: the "Subscription timeline" block between Subscription and Module switches. Newest first, one line per moment, the date in muted tabular text, the event word, and the detail under it:

- `2026-12-06 Trial extended` / `+7 days, support call about the invoice` (an audit row, reason included)
- `2026-11-25 Billing period started` / `pro-2026` (a timestamp on the subscription row)
- `2026-11-20 Override granted` / `limit.users, = 40, pilot onboarding`
- `2026-10-11 Trial used` (no detail, so no second line)

At 430px the date and the event word stay on one line and the detail wraps under them; nothing overlaps or clips.

**How they were made**: `pnpm --filter @avuny/platform-web api:generate && build`, the `dist` served statically on port 4180, and Playwright intercepting the platform API at `http://localhost:8788/api/**` with two fixtures: `GET /api/platform-auth/me` (a support admin) and `GET /api/platform-organizations/:id` (Nile Trading Co., Pro plan, six members, one override, six timeline entries). The theme comes from `localStorage["theme"]`. No real backend was involved, so these show layout and copy, not live data.
