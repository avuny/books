# Capture runs

One line per set committed to this directory, as the README's contract requires: run id, branch head,
date, inspector.

- run 49515077726 (`Mobile emulator preview`, artifact `mobile-emulator-preview-110`, head `a63467eb`),
  captured 2026-12-15, inspected and committed 2026-12-21 by agent-001. 17 frames: `en-light-01..08`,
  `en-light-12`, `en-dark-01..03`, `ar-cold1-home-STILL-LTR`, `ar-cold2-home-RTL`, `ar-more`, `ar-purchases`,
  and the sign-in scaffold. Inspected, not merely copied: `en-light-04-sales-orders` is a red
  "An unknown error occurred" screen (#1265), `en-dark-01-home` keeps a light tab bar with an unreadable
  selected label (#1280), and `ar-cold1-home-STILL-LTR` is the cold-start mirroring defect (#1293).
  The set does not meet the full #790 minimum: no offline/reconnect pair (the branch removed that pass),
  no Arabic dark frames, and no wide-screen frame. Stated here rather than left to be discovered.
