# Bill of materials module structure review (issue #609)

Screenshots from the CI Web e2e run of PR #609 (`bill-of-materials.e2e.ts`), one contact sheet per screen. The run is 47251209051 on commit `0e3082cd`; the PR merged before these sheets were committed, so they land here in a follow-up docs change.

Each sheet has two rows. The top row is desktop (1280x720) in this order: English light, English dark, Arabic light (RTL), Arabic dark (RTL). The bottom row repeats the same four variants at phone width (390x844). Tiles are labelled with the attachment name the spec gave them.

| Sheet | Screen |
|---|---|
| `list.png` | Bills of materials list: search, show-inactive filter, create, row menu, and the mobile cards |
| `form.png` | New BOM form: header fields, output item and unit, component lines with scrap percent, additional costs |
| `details.png` | BOM detail: header with output item and default badge, component table, additional-cost table, cost estimate |

What to look at: no clipped or overlapping text, RTL mirrors the layout rather than only the text, the list table becomes cards at phone width, and the quantity and amount columns keep their alignment.

Known nits, unchanged by this change:

- Quantities render with the stored scale (`2.000000`, `1.000000`), because the API sends decimal strings and the module prints them as-is. Formatting to the unit precision is a separate change.
- At phone width the component, cost and availability tables scroll horizontally instead of becoming cards, so the rightmost column is off-screen until the region is scrolled. They are keyboard-scrollable as of `0e3082cd` (focusable region labelled with the section title), which is what the mobile axe check requires; turning them into cards would be a design change.
