# Payments: the gateway's failure reason (A5-01a, slice 1 of #155)

Four captures of `/payments` with the status filter on **Failed**:

| File | Viewport | Theme |
| --- | --- | --- |
| `payment-failure-desktop-light.png` | 1440x1100 | light |
| `payment-failure-desktop-dark.png` | 1440x1100 | dark |
| `payment-failure-narrow-light.png` | 430x1100 | light |
| `payment-failure-narrow-dark.png` | 430x1100 | dark |

English only: the admin app is English by decision Q22.

**What to look at**: two failed payments, and the difference between them.

- **Nile Trading Co.** carries the reason the gateway sent. Under the invoice, reference and proof
  line there is a red line: `Gateway failure reason: card_declined: insufficient funds (12/6/2026, 9:41:00 AM)`.
- **Delta Logistics** is failed with no reason on the event. The row shows `Failed` and nothing else:
  no red line, no placeholder `-`.

The second row is the point of the review round. The first cut drew the red line for every failed
payment and fell back to `-` when the reason was empty, which would have read
`Gateway failure reason: -` on every real failure: neither gateway adapter sets `reason` on a
`payment_failed` event yet. The line now renders only when there is a reason to show. Mapping each
adapter's own failure text is recorded in `PROGRESS.md` as the next slice, and it waits on the
owner's provider accounts (AC12/AC13).

At 430px the reason wraps to two lines under the row and does not overlap the invoice line; the dark
theme reads the same as the panel's other destructive text.

**How they were made**: `pnpm --filter @avuny/platform-web api:generate && build`, the `dist` served
statically on port 4180, and Playwright intercepting the platform API at `http://localhost:8788/api/**`
with fixtures for `/platform-auth/me`, `/platform-payments`, `/platform-provider-events`,
`/platform-invoices`, `/platform-billing-metrics`, `/platform-bank-details` and
`/platform-legal-details`. The status filter is switched to "Failed" in the page before the capture.
The theme comes from `localStorage["theme"]`. No real backend was involved, so these show layout and
copy, not live data.
