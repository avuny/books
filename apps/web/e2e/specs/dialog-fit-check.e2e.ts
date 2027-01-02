import { expect, test } from "@playwright/test"

import { expectDialogContentFits } from "../captures/dialog-fit.ts"

/**
 * #2205: the capture check has to be able to fail.
 *
 * The check was narrowed twice while the three capture screens were being built: once because a red
 * named its rule and not its element, and once because the rule it named was `DialogFooter`'s
 * deliberate `-mx-4 -mb-4` bleed rather than a defect. A guard that has been narrowed until it
 * never fires is worse than no guard, because it reads as protection. These two fixtures pin both
 * directions, with no database and no seeded organization: the shape #2199 was about has to red,
 * and a dialog with a bleeding footer has to pass.
 */
const shell = (inner: string) => `<!doctype html>
<html><head><style>
  body { margin: 0; font: 14px system-ui; }
  [role="dialog"] { width: 320px; padding: 16px; }
</style></head><body>${inner}</body></html>`

test.describe("the dialog fit check", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("fails a dialog whose table is wider than the box that clips it", async ({
    page,
  }) => {
    // #2199's shape exactly: the wrapper scrolls, so the dialog box does not overflow, and the
    // table inside it still does not fit - which is the defect a screenshot at 384px hid.
    await page.setContent(
      shell(`
      <div role="dialog">
        <div style="overflow-x: auto">
          <table style="width: 900px"><tbody><tr><td>a column that cannot fit</td></tr></tbody></table>
        </div>
      </div>`)
    )
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    let message = ""
    try {
      await expectDialogContentFits(page, dialog, "deliberate overflow")
    } catch (e) {
      message = String((e as Error).message ?? e)
    }
    expect(
      message,
      "the check must fail a table that does not fit its container"
    ).toContain("table fits the container that clips it")
  })

  test("passes a dialog whose footer bleeds by negative margins", async ({
    page,
  }) => {
    // The false positive that made the check useless: the footer's bar is deliberately 32px wider
    // than the content box, and that is not a defect.
    await page.setContent(
      shell(`
      <div role="dialog">
        <div style="overflow-x: auto">
          <table style="width: 288px"><tbody><tr><td>fits</td></tr></tbody></table>
        </div>
        <div style="margin: 0 -16px -16px; padding: 16px; border-top: 1px solid #ddd">footer</div>
      </div>`)
    )
    const dialog = page.getByRole("dialog")
    await expect(dialog).toBeVisible()
    await expectDialogContentFits(page, dialog, "bleeding footer")
  })
})
