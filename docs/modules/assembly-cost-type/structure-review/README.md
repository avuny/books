# Assembly cost type module structure review (issue #479)

Screenshots from the CI Web e2e run of this PR (`assembly-cost-type.e2e.ts`), one contact sheet per screen.

Each sheet has two rows. The top row is desktop (1280x720) in this order: English light, English dark, Arabic light (RTL), Arabic dark (RTL). The bottom row repeats the same four variants at phone width (390x844). Tiles are labelled with the attachment name the spec gave them.

| Sheet | Screen |
|---|---|
| `list-empty.png` | The list before the test creates anything: the two default cost types, search, the inactive toggle and the create button |
| `form.png` | The create dialog |
| `list.png` | The list with the created cost type in the table and in the mobile card |
| `details.png` | The details page of the created cost type |

What to look at: no sideways scrolling, no clipped or overlapping text, RTL mirrors the layout rather than only the text, the table becomes cards at phone width, and the dialog fits the phone viewport.
