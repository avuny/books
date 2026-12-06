# Organization detail: suspend and lift a suspension (A4-02a, slice 3 of #154)

Eight captures of `/organizations/:orgId` after the suspend action landed: the same screen in both
organization states.

| File | Organization | Viewport | Theme |
| --- | --- | --- | --- |
| `org-suspend-active-desktop-light.png` | active | 1440x1000 | light |
| `org-suspend-active-desktop-dark.png` | active | 1440x1000 | dark |
| `org-suspend-active-narrow-light.png` | active | 430x1000 | light |
| `org-suspend-active-narrow-dark.png` | active | 430x1000 | dark |
| `org-suspend-suspended-desktop-light.png` | suspended | 1440x1000 | light |
| `org-suspend-suspended-desktop-dark.png` | suspended | 1440x1000 | dark |
| `org-suspend-suspended-narrow-light.png` | suspended | 430x1000 | light |
| `org-suspend-suspended-narrow-dark.png` | suspended | 430x1000 | dark |

English only: the admin app is English by decision Q22.

**What to look at**: the "Back office actions" block, first section, "Suspend organization".

- Active organization: a reason field and a `Suspend organization` button in the destructive tint,
  disabled until a reason is typed, above the existing plan, trial and override actions.
- Suspended organization: the header shows two badges, `suspended` for the organization status and
  `suspended` for the access state, and the same section's button reads `Lift suspension` in the
  outline style.
- The block only renders for an admin holding `suspend:platform-organization` (super_admin); a
  support admin sees the rest of the actions and not this one.
- At 430px the note wraps to three lines and the button keeps its size; nothing overlaps or clips.

**How they were made**: `pnpm --filter @avuny/platform-web api:generate && build`, the `dist` served
statically on port 4180, and Playwright intercepting the platform API at `http://localhost:8788/api/**`
with three fixtures: `GET /api/platform-auth/me` (a super admin), `GET /api/platform-plans` (one
plan for the assign picker) and `GET /api/platform-organizations/:id` in both states. The theme comes
from `localStorage["theme"]`. No real backend was involved, so these show layout and copy, not live
data.
