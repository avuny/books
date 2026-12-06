# P8 review captures

The native preview evidence for PR #439 lives here — **committed**,
not only as a workflow artifact, so it survives artifact expiration
(artifacts expire after 30 days).

## Contract

- Source of truth: the `mobile-emulator-preview-<run number>`
  artifact from the `Mobile emulator preview` workflow (#790).
  A set is copied here only **after Bot-001 has inspected it**.
- Naming: `<locale>-<theme>-<nn>-<screen>.png`, e.g.
  `en-light-01-home.png`, `ar-dark-02-more.png`.
- Minimum set (#790): five tabs, Create bottom sheet, Home with
  dashboard widgets, More with the grouped launcher, one list + one
  detail, one empty/error state — light and dark, English and Arabic
  (RTL), phone portrait — plus the offline/reconnect pair.
- Each committed set records its workflow run id in
  `RUNS.md` in this directory (one line per run: run id, branch head,
  date, inspector).

## Status

Empty for now: the capture set is gated on the auth question in #788
(comment 7438318221). The workflow currently runs only the smoke flow
(app launches to the sign-in scaffold); the full capture flow is
disabled behind `PREVIEW_CAPTURES_ENABLED` until Khaled approves the
preview-only session injection. See
`apps/mobile/docs/emulator-preview.md` ("The auth gate").
