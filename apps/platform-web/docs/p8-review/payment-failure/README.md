# Payments: the gateway's failure reason (A5-01a, slice 1 of #155)

Four captures of `/payments` with the status filter on **Failed**:

| File | Viewport | Theme |
| --- | --- | --- |
| `payment-failure-desktop-light.png` | 1440x1100 | light |
| `payment-failure-desktop-dark.png` | 1440x1100 | dark |
| `payment-failure-narrow-light.png` | 430x1100 | light |
| `payment-failure-narrow-dark.png` | 430x1100 | dark |

English only: the admin app is English by decision Q22.

**What to look at**: the failed payment row. Under the invoice, reference and proof line, a payment
the gateway failed now shows a red line with what the gateway said and when:

`Gateway failure reason: card_declined: insufficient funds (12/6/2026, 9:41:00 AM)`

Before this change the row said "Failed" and nothing else, and the reason lived only inside the raw
event payload in the ledger below. At 430px the line wraps to two lines under the row and does not
overlap the invoice line.

**How they were made**: `pnpm --filter @avuny/platform-web api:generate && build`, the `dist` served
statically on port 4180, and Playwright intercepting the platform API at `http://localhost:8788/api/**`
with fixtures for `/platform-auth/me`, `/platform-payments`, `/platform-provider-events`,
`/platform-invoices`, `/platform-billing-metrics`, `/platform-bank-details` and
`/platform-legal-details`. The status filter is switched to "Failed" in the page before the capture.
The theme comes from `localStorage["theme"]`. No real backend was involved, so these show layout and
copy, not live data.
