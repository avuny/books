// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ParkDialog, type ParkChoice } from "./park-dialog"

// This is a choice-contract test, not a rendering test: the labels are translated elsewhere and
// are not what can go wrong here. Mocking the translator keeps the assertion on the choice.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}))

afterEach(cleanup)

/**
 * The park dialog's choice contract (#624 criterion 3, #1893).
 *
 * The e2e journeys walk these outcomes through the real app, which is the right place to prove
 * the screen as a whole. What they cannot cheaply pin is this file's own contract: that each
 * control reports exactly one choice, and that a dismissal is never read as consent to discard
 * a cart. A dialog whose escape path reported "discard" would still pass a happy-path journey,
 * and would lose a cashier's cart on a stray keypress.
 */
describe("park dialog choice contract (#624 criterion 3)", () => {
  const setup = () => {
    const onChoose = vi.fn<(choice: ParkChoice) => void>()
    render(<ParkDialog open onChoose={onChoose} />)
    return onChoose
  }

  it("reports preserve when the cashier keeps the cart and leaves", async () => {
    const onChoose = setup()
    await userEvent.click(
      screen.getByRole("button", { name: "ui.parkPreserve" })
    )
    expect(onChoose).toHaveBeenCalledTimes(1)
    expect(onChoose).toHaveBeenCalledWith("preserve")
  })

  it("reports discard only from the discard control", async () => {
    const onChoose = setup()
    await userEvent.click(
      screen.getByRole("button", { name: "ui.parkDiscard" })
    )
    expect(onChoose).toHaveBeenCalledTimes(1)
    expect(onChoose).toHaveBeenCalledWith("discard")
  })

  it("reports stay from the stay control", async () => {
    const onChoose = setup()
    await userEvent.click(screen.getByRole("button", { name: "ui.parkStay" }))
    expect(onChoose).toHaveBeenCalledTimes(1)
    expect(onChoose).toHaveBeenCalledWith("stay")
  })

  it("treats a dismissal as stay, never as discard", async () => {
    const onChoose = setup()
    await userEvent.keyboard("{Escape}")
    expect(onChoose).toHaveBeenCalledWith("stay")
    expect(onChoose).not.toHaveBeenCalledWith("discard")
  })

  it("reports nothing until the cashier answers", () => {
    const onChoose = setup()
    expect(onChoose).not.toHaveBeenCalled()
  })
})
