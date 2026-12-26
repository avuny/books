import { expect } from "@playwright/test"

export type DialogFitInput = {
  /** The viewport the capture is taken at. */
  viewportWidth: number
  dialog: { scrollWidth: number; clientWidth: number }
  /** The table inside the dialog, and the box that clips it. Null when the dialog has no table. */
  table: { table: number; container: number } | null
}

/**
 * The rules, as a pure decision, so the failing direction can be tested without a browser: the
 * capture measures the DOM and hands the numbers here, and `apps/web/scripts/dialog-fit.test.ts`
 * proves each rule can fail. A guard narrowed until it never fires reads as protection, so the
 * decision is separated from the measuring on purpose.
 */
export function judgeDialogFit(input: DialogFitInput): string[] {
  const violations: string[] = []
  if (input.dialog.scrollWidth > input.dialog.clientWidth + 1) {
    violations.push(
      `the dialog does not overflow its own box (scrollWidth ${input.dialog.scrollWidth} > clientWidth ${input.dialog.clientWidth})`
    )
  }
  // Desktop only: a five-column table with inputs cannot fit 390px, and the wrapper is there to
  // scroll it. Pretending otherwise would fail honest layouts.
  if (
    input.viewportWidth >= 1024 &&
    input.table &&
    input.table.table > input.table.container + 1
  ) {
    violations.push(
      `table fits the container that clips it at ${input.viewportWidth}px (table ${input.table.table} > container ${input.table.container})`
    )
  }
  return violations
}

/**
 * #2205: what a dialog frame has to prove, stated as an assertion instead of a glance.
 *
 * #2199 was a width class that never applied: the dialog rendered 384px wide, the table inside it
 * clipped a column, and a screenshot at that size looks like a complete dialog. So a capture of a
 * dialog asserts, per combination:
 *  - the dialog sits inside the viewport, and the dialog box itself does not overflow
 *    (`scrollWidth <= clientWidth`);
 *  - at desktop the table the person types into fits the container that clips it, measured
 *    (`table.scrollWidth <= container.clientWidth`), which is #2199's shape and the one a picture
 *    cannot show;
 *  - the page never scrolls sideways, at any viewport.
 *
 * **Why there is no per-element "wider than its own box" scan.** There was one, and it failed the
 * first capture run on `DialogFooter`'s `-mx-4 -mb-4`: the footer bar bleeds to the dialog's edges
 * by design, which makes its parent's `scrollWidth` 16px larger than its `clientWidth` by
 * construction. A scan cannot tell a deliberate bleed from a defect, and a rule that fails every
 * dialog with a footer is not a rule. The two measurements above cover the defect #2199 was about
 * without inventing one. `e2e/specs/dialog-fit-check.e2e.ts` proves the check still bites.
 *
 * At 390 the container is allowed to scroll - a five-column table with inputs cannot fit 390px and
 * pretending otherwise would fail honest layouts - so there the assertions are the dialog's box and
 * the page.
 */
export async function expectDialogContentFits(
  page: import("@playwright/test").Page,
  dialog: import("@playwright/test").Locator,
  label: string
) {
  const vp = page.viewportSize()!
  const box = (await dialog.boundingBox())!
  expect(
    box.x,
    `${label}: dialog left edge inside the viewport`
  ).toBeGreaterThanOrEqual(0)
  expect(
    box.x + box.width,
    `${label}: dialog right edge inside the viewport`
  ).toBeLessThanOrEqual(vp.width + 0.5)

  // Diagnostics first, assertions after: one run should name what overflows as well as that
  // something does. These are printed and never asserted on - the rules are the dialog box and the
  // table, and a log line cannot fail a build.
  const widest = await dialog.evaluate((el) =>
    Array.from(el.querySelectorAll<HTMLElement>("*"))
      .map((c) => ({
        tag: c.tagName.toLowerCase(),
        className: typeof c.className === "string" ? c.className.slice(0, 60) : "",
        text: (c.textContent ?? "").trim().slice(0, 30),
        overflowX: getComputedStyle(c).overflowX,
        scrollWidth: c.scrollWidth,
        clientWidth: c.clientWidth,
      }))
      .filter((c) => c.scrollWidth > c.clientWidth + 1)
      .sort((a, b) => b.scrollWidth - b.clientWidth - (a.scrollWidth - a.clientWidth))
      .slice(0, 3)
  )
  console.log(`widest ${label}: ${JSON.stringify(widest)}`)
  const dialogBox = await dialog.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }))
  console.log(
    `dialog box ${label}: scrollWidth ${dialogBox.scrollWidth} clientWidth ${dialogBox.clientWidth}`
  )
  const measured = await dialog.evaluate((el) => {
    const table = el.querySelector("table")
    if (!table) return null
    const container = table.parentElement as HTMLElement | null
    return { table: table.scrollWidth, container: container?.clientWidth ?? 0 }
  })
  expect(measured, `${label}: a table to measure`).not.toBeNull()
  console.log(
    `table fit ${label}: table ${measured!.table} container ${measured!.container}`
  )
  const violations = judgeDialogFit({
    viewportWidth: vp.width,
    dialog: dialogBox,
    table: measured,
  })
  expect(violations, `${label}: ${violations.join("; ")}`).toEqual([])

  const pageScrollsSideways = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1
  )
  expect(
    pageScrollsSideways,
    `${label}: the page does not scroll sideways`
  ).toBe(false)
}
