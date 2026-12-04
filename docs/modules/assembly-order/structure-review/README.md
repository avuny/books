# Assembly order module structure review (issue #479)

Screenshots from the CI Web e2e run of PR #611 (`assembly-order.e2e.ts`), one contact sheet per screen.

Each sheet has two rows. The top row is desktop (1280x720) in this order: English light, English dark, Arabic light (RTL), Arabic dark (RTL). The bottom row repeats the same four variants at phone width (390x844). Tiles are labelled with the attachment name the spec gave them.

| Sheet | Screen |
|---|---|
| `list.png` | Assembly orders list: search, status filter, date range, create, row actions, total count, and the mobile cards |
| `form.png` | New assembly order form: header, produced batch, components, additional costs, preview and save |
| `detail-draft.png` | Draft detail with the edit, copy, post, cancel, delete and back actions |
| `detail-posted.png` | Posted detail with movements, consumptions and the batch trace section |
| `detail-reversed.png` | Reversed detail |

What to look at: no sideways scrolling, no clipped or overlapping text, RTL mirrors the layout rather than only the text, the table becomes cards at phone width, and the money and quantity columns keep their alignment.

Known nit, unchanged by this PR: quantities render with the stored scale (`2.000000`) in the list cards and detail tables, because the API sends them as decimal strings and this module prints them as-is. Formatting them to the unit precision is a separate change.
