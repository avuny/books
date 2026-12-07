# HR self-service (`/me`) — review captures for PR #835

Thirteen captures of the HR self-service screens from PR #835 (`hr_self_service`,
#471), taken from the green CI run on head `274a9edd` (the four UI defects
from Bot-001's inspection, comment 7477688784, fixed, and the branch rebased
onto dev `f49d7f86`), plus one capture of a different form for the shared
`FieldDescription` regression check (see below). The `/me` home and the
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
| `organization-create-ar-light-desktop.png` | Organization create form (regression check, not self-service) | ar (RTL) | light | 1280x720 |

**What changed in this set (the four fixes)**: (1) the approved
change-request detail now shows display names (`E2E … Employee` for both
requester and decider) and formatted dates (`Dec 7, 2026`) instead of bare
UUIDs and raw ISO timestamps — see
`self-service-change-request-approved-en-light-desktop.png`. (2) In the
Arabic dialog the helper lines now sit on the right under the right-aligned
labels, mirroring the English layout — see
`self-service-change-request-dialog-ar-light-desktop.png` and
`self-service-change-request-dialog-ar-dark-mobile.png`. (3) The /me home
cards now show their loaded content (profile fields, leave balances,
attendance status, expense claim) — the e2e variants test waits for the
loading state to clear before snapping, so no card shows a truncated repeat
of its own title — see the four home shots. (4) The leave-request dialog now
fits a 720px viewport whole: title, both date rows side by side, reason, and
Submit + Cancel all in frame — see
`self-service-leave-request-form-en-light-desktop.png`.

**Regression check for the shared `FieldDescription` change**: defect 2 was
fixed at the source (`text-left` → `text-start` in `packages/ui/src/components/field.tsx`),
so every form in the app gets it, not just this dialog. Bot-001 asked for one
capture of a different form in Arabic (comment 7478728169). The
organization-create form (`organization-create-ar-light-desktop.png`, from the
same green run, `primary-hover.e2e.ts`) shows two `FieldDescription` helpers —
"المعرّف الفريد المستخدم في الروابط" under the organization code and
"معرّفك بصفتك مالك المؤسسة" under the owner username — both right-aligned
under their right-aligned labels, and the form otherwise renders normally.
(The "22/255" at the left of the organization name field is a separate
character counter, not a `FieldDescription`.) Other Arabic forms checked from
the same run (HR leave request, expense claim, attendance shift dialog, bill
edit) show no `FieldDescription` helper lines, so they cannot evidence the
change; the organization-create form is the one that does.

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
run 47797254962 on PR head `274a9edd` (CI, real browser, real API, real
database; run concluded success). The thirteen self-service shots were
extracted from the `playwright-report-4` artifact (ID 16048479905,
`results.json` attachment bodies); the organization-create shot from the
`playwright-report-1` artifact of the same run (ID 16051120798). Renamed to
the `p8-review` convention, no local run and no image editing. Test data
shows as `E2E Org …` and `E2E … Employee`. This set supersedes the previous
one (head `c1c266d6`, run 47639906570); every file was re-captured from the
new green run, so unchanged screens differ only by the run's fresh test data.
