// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "./dialog.js"
import { Sheet, SheetContent, SheetTitle } from "./sheet.js"
import { UiLabelsProvider } from "@workspace/ui/providers/ui-labels-provider"

afterEach(cleanup)

/**
 * #1208: the icon-only close button of the shared dialog and sheet took its
 * accessible name from a hardcoded English string. It now follows the label an
 * app provides, and keeps "Close" when no provider is mounted.
 */
describe("dialog and sheet close label (#1208)", () => {
  const dialog = (
    <Dialog open>
      <DialogContent>
        <DialogTitle>t</DialogTitle>
      </DialogContent>
    </Dialog>
  )
  const sheet = (
    <Sheet open>
      <SheetContent>
        <SheetTitle>t</SheetTitle>
      </SheetContent>
    </Sheet>
  )

  it("keeps the English name without a provider", () => {
    render(dialog)
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy()
  })

  it("uses the provided label on the dialog", () => {
    render(<UiLabelsProvider closeLabel="إغلاق">{dialog}</UiLabelsProvider>)
    expect(screen.getByRole("button", { name: "إغلاق" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull()
  })

  it("uses the provided label on the sheet", () => {
    render(<UiLabelsProvider closeLabel="إغلاق">{sheet}</UiLabelsProvider>)
    expect(screen.getByRole("button", { name: "إغلاق" })).toBeTruthy()
  })
})
