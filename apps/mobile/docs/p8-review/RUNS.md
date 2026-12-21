# Capture runs

One entry per set committed to this directory, as the README's contract requires: run id, branch head,
date, inspector, and where the frames live.

- run 49515077726 (`Mobile emulator preview`, artifact `mobile-emulator-preview-110`, head `a63467eb`),
  captured 2026-12-15, inspected and committed 2026-12-21 by agent-001. 17 frames: `en-light-01..08`,
  `en-light-12`, `en-dark-01..03`, `ar-cold1-home-STILL-LTR`, `ar-cold2-home-RTL`, `ar-more`, `ar-purchases`,
  and the sign-in scaffold. Inspected, not merely copied: `en-light-04-sales-orders` is a red
  "An unknown error occurred" screen (#1265), `en-dark-01-home` keeps a light tab bar with an unreadable
  selected label (#1280), and `ar-cold1-home-STILL-LTR` is the cold-start mirroring defect (#1293).
  The set does not meet the full #790 minimum: no offline/reconnect pair (the branch removed that pass),
  no Arabic dark frames, and no wide-screen frame. Stated here rather than left to be discovered.

- run 50697320713 (`Mobile emulator preview`, artifact `mobile-emulator-preview-133`, head `fe7c4de661`),
  captured 2026-12-21 00:26 UTC, inspected and committed 2026-12-21 by agent-001. Frames are in
  `2026-12-21/` — 17 distinct screens (the artifact carries 34 files because the flow writes each frame
  twice, under `maestro-output/` and `screenshots/`). Same screen list as the 15 Dec set, re-captured on a
  head that also carries the APK upload change and the docs commits. The defects are unchanged at this
  head: `en-light-04-sales-orders` is still the #1265 error screen, `en-dark-01-home` still has the light
  tab bar with an unreadable selected label (#1280), and `ar-cold1-home-STILL-LTR` is still LTR (#1293).
  The 2026-12-15 set stays at this directory's root, untouched, because it is the set that was shown.
