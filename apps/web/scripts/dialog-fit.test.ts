import { describe, expect, it } from "vitest"

import { judgeDialogFit } from "../e2e/captures/dialog-fit.ts"

/**
 * #2205: the capture's dialog-fit rule has to be able to fail.
 *
 * The rule was narrowed twice while the three capture screens were built: once because a red named
 * the rule and not the element, and once because the rule it named was `DialogFooter`'s deliberate
 * `-mx-4 -mb-4` bleed rather than a defect. A guard that has been narrowed until it never fires is
 * worse than no guard, because it reads as protection. These cases pin both directions.
 */
describe("judgeDialogFit", () => {
  it("fails a dialog whose table is wider than the box that clips it", () => {
    // #2199's shape: the dialog box itself is fine, the table inside it does not fit.
    const violations = judgeDialogFit({
      viewportWidth: 1440,
      dialog: { scrollWidth: 768, clientWidth: 768 },
      table: { table: 900, container: 734 },
    })
    expect(violations).toHaveLength(1)
    expect(violations[0]).toContain("table fits the container that clips it")
  })

  it("fails a dialog that overflows its own box", () => {
    const violations = judgeDialogFit({
      viewportWidth: 390,
      dialog: { scrollWidth: 578, clientWidth: 358 },
      table: { table: 734, container: 358 },
    })
    expect(violations).toHaveLength(1)
    expect(violations[0]).toContain("the dialog does not overflow its own box")
  })

  it("passes a dialog whose table scrolls inside its wrapper at 390px", () => {
    // The mobile case that made the desktop rule desktop-only: the container is allowed to scroll.
    const violations = judgeDialogFit({
      viewportWidth: 390,
      dialog: { scrollWidth: 358, clientWidth: 358 },
      table: { table: 734, container: 324 },
    })
    expect(violations).toEqual([])
  })

  it("passes a dialog with a footer that bleeds by negative margins", () => {
    // The false positive that made the first version useless: the footer's bar is deliberately
    // wider than the content box, and the rule no longer looks at it at all.
    const violations = judgeDialogFit({
      viewportWidth: 1440,
      dialog: { scrollWidth: 768, clientWidth: 768 },
      table: { table: 734, container: 734 },
    })
    expect(violations).toEqual([])
  })

  it("allows a one-pixel rounding difference and no more", () => {
    expect(
      judgeDialogFit({
        viewportWidth: 1440,
        dialog: { scrollWidth: 769, clientWidth: 768 },
        table: { table: 735, container: 734 },
      })
    ).toEqual([])
    expect(
      judgeDialogFit({
        viewportWidth: 1440,
        dialog: { scrollWidth: 770, clientWidth: 768 },
        table: { table: 736, container: 734 },
      })
    ).toHaveLength(2)
  })
})
