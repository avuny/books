# Quick-sale price lockdown captures (#801 slice 2)

Evidence for PR #933 at head **6ddf6e4021bfbef374e3822d6ff21af1431445a7**, from Tests run **47795033842**, Web e2e shard 2 of 6, all 9 specs passed. Captured by `apps/web/e2e/specs/pos-price-lockdown.e2e.ts` and inspected one by one.

| Capture | Locale | Theme | Viewport | What it shows |
|---|---|---|---|---|
| price-lockdown-en-light-desktop.png | en | light | 1440x900 | Price as read-only text, no discount input |
| price-lockdown-en-dark-desktop.png | en | dark | 1440x900 | Same, dark theme |
| price-lockdown-ar-light-desktop.png | ar | light | 1440x900 | Same, RTL |
| price-lockdown-ar-dark-desktop.png | ar | dark | 1440x900 | Same, RTL dark |
| price-lockdown-en-light-mobile.png | en | light | 390x844 | Same, phone width |
| price-lockdown-en-dark-mobile.png | en | dark | 390x844 | Same, phone width dark |
| price-lockdown-ar-light-mobile.png | ar | light | 390x844 | Same, RTL phone width |
| price-lockdown-ar-dark-mobile.png | ar | dark | 390x844 | Same, RTL phone width dark |
| price-lockdown-no-price.png | en | light | 1440x900 | No-price item: explanation shown, Charge disabled |

Inspection notes:

- The unit price renders as plain text (`pos-line-price`), not an input; there is no price or discount textbox anywhere in the cart line.
- Qty stays editable; the line net, subtotal and total compute from the server price.
- The no-price item shows "-" for the price, the destructive explanation line, and Charge stays disabled with a 0.00 total: no silent zero.
- RTL variants mirror the layout correctly and the Arabic copy is complete.
