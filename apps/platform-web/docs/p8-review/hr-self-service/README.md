# HR self-service (`/me`) — review captures for PR #835

Thirteen captures of the HR self-service screens from PR #835 (`hr_self_service`,
#471), taken from the green CI run on head `c1c266d6`. The `/me` home and the
profile change-request dialog are covered in four layout variants each; the
remaining screens are the journey captures in English, light theme, desktop
width.

| File | Screen | Locale | Theme | Viewport |
| --- | --- | --- | --- | --- |
| `self-service-home-en-light-mobile.png` | /me home | en | light | 390x844 |
| `self-service-home-ar-light-desktop.png` | /me home | ar (RTL) | light | 1280x720 |
| `self-service-home-en-dark-desktop.png` | /me home | en | dark | 1280x720 |
| `self-service-home-ar-dark-mobile.png` | /me home | ar (RTL) | dark | 390x844 |
| `self-service-home-viewer-en-light-desktop.png` | /me home, viewer role | en | light | 1280x720 |
| `self-service-home-clocked-in-en-light-desktop.png` | /me home after clock-in | en | light | 1280x720 |
| `self-service-change-request-dialog-en-light-mobile.png` | Profile change-request dialog | en | light | 390x844 |
| `self-service-change-request-dialog-ar-light-desktop.png` | Profile change-request dialog | ar (RTL) | light | 1280x720 |
| `self-service-change-request-dialog-en-dark-desktop.png` | Profile change-request dialog | en | dark | 1280x720 |
| `self-service-change-request-dialog-ar-dark-mobile.png` | Profile change-request dialog | ar (RTL) | dark | 390x844 |
| `self-service-change-request-form-en-light-desktop.png` | Profile change-request form | en | light | 1280x720 |
| `self-service-change-request-approved-en-light-desktop.png` | Profile change-request, approved | en | light | 1280x720 |
| `self-service-leave-request-form-en-light-desktop.png` | Leave request form | en | light | 1280x720 |

**What to look at**: the Arabic shots first — this is the first HR self-service
screen, and the RTL layout is what cannot be checked from the diff. The sidebar
sits on the right, headings and cards are right-aligned, and the change-request
dialog fields read right-to-left. The /me home shows one card per enabled
feature (Profile, Leave, Attendance, Expenses, Profile change requests); the
payslip card is hidden because payroll (#469) has not merged. The viewer shot
shows the home with no create, clock-in or decide buttons. The clocked-in shot
shows the populated sections (profile, leave balances, open attendance record,
expense claim and balance). The leave form shows leave type, start/end dates,
full/half day and reason.

**Coverage note (honest)**: the four layout variants are the same diagonal the
other UI PRs use — each of en/ar, light/dark, desktop/mobile appears, but not
every combination. Not covered here: en/dark mobile and ar/light mobile home
and dialog, ar/dark desktop home and dialog, and the journey screens
(change-request form, approved, leave form, clocked-in, viewer) in any
combination other than en/light/desktop. The plain member home in en/light/
desktop is shown by the clocked-in and viewer shots, not by a dedicated capture.
A fuller matrix would need new e2e variants or a local capture; neither was run
for this set.

**How they were made**: Playwright `snap()` attachments from the Tests workflow
run 47639906570 on PR head `c1c266d6` (CI, real browser, real API, real
database; run concluded success). Extracted from the `playwright-report-3`
artifact (`results.json` attachment bodies), renamed to the `p8-review`
convention, no local run and no image editing. Test data shows as `E2E Org …`
and `E2E … Employee`. Two capture artefacts: the leave-request dialog is taller
than the viewport, so the Reason field is cut at the fold; the Arabic home
sidebar shows skeleton loading bars while the org switcher loads.
