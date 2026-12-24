// Component tests for the plan price section (#2095 review, 8017502296).
//
// The bug these cover: the amount field on an existing row was uncontrolled and the edit path
// returned silently when the text did not parse, with the error wired to the add path alone. So
// invalid text stayed on screen with no message, and after a save the field still showed text the
// server never received. On a screen whose whole job is setting prices, that is a displayed price
// that is not the price.
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { PlanPrices, type PlanPricesCopy } from "./plan-prices-section"
import type { PriceMap } from "./plan-prices"

const copy: PlanPricesCopy = {
  title: "Prices",
  help: "One row per currency and interval.",
  empty: "No price yet. Add one below.",
  currency: "Currency",
  interval: "Interval",
  amount: "Amount",
  amountHelp: "Type the price the customer pays: 29.00, not 2900.",
  add: "Add price",
  remove: "Remove",
  invalidAmount:
    "Enter an amount with at most two decimals, for example 29.00.",
  duplicate: "That currency and interval already has a price.",
  monthly: "Monthly",
  yearly: "Yearly",
}

const savedPrices: PriceMap = {
  "USD:monthly": { currency: "USD", interval: "monthly", amountMinor: 2900 },
}

afterEach(cleanup)

describe("PlanPrices", () => {
  it("shows the stored amount for an existing row", () => {
    render(<PlanPrices value={savedPrices} onChange={() => {}} copy={copy} />)
    expect(screen.getByLabelText("Amount USD:monthly")).toHaveProperty(
      "value",
      "29.00"
    )
  })

  it("keeps unparseable text visible and says so, without sending a price", async () => {
    const onChange = vi.fn()
    render(<PlanPrices value={savedPrices} onChange={onChange} copy={copy} />)
    const amount = screen.getByLabelText("Amount USD:monthly")

    // One change event, so the assertion is about the finished text rather than the valid prefixes
    // a keystroke-by-keystroke type would send on the way ("2", "29").
    fireEvent.change(amount, { target: { value: "29,00" } })

    expect(amount).toHaveProperty("value", "29,00")
    expect(amount.getAttribute("aria-invalid")).toBe("true")
    expect(screen.getByRole("alert").textContent).toBe(copy.invalidAmount)
    expect(onChange).not.toHaveBeenCalled()
  })

  it("sends the parsed amount once the text parses again, and clears the error", async () => {
    const onChange = vi.fn()
    render(<PlanPrices value={savedPrices} onChange={onChange} copy={copy} />)
    const amount = screen.getByLabelText("Amount USD:monthly")

    await userEvent.clear(amount)
    await userEvent.type(amount, "31.50")

    expect(onChange).toHaveBeenCalled()
    const sent = onChange.mock.calls.at(-1)?.[0] as PriceMap
    expect(sent["USD:monthly"]?.amountMinor).toBe(3150)
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("shows the stored amount again after a save, not the text that was typed", async () => {
    // The editor remounts the section after a save (key={saveSeq}), which is what drops the text.
    const Harness = () => {
      const [prices, setPrices] = useState<PriceMap>(savedPrices)
      const [token, setToken] = useState(0)
      return (
        <>
          <PlanPrices
            key={token}
            value={prices}
            onChange={setPrices}
            copy={copy}
          />
          <button type="button" onClick={() => setToken((n) => n + 1)}>
            save
          </button>
        </>
      )
    }
    render(<Harness />)
    const amount = screen.getByLabelText("Amount USD:monthly")

    fireEvent.change(amount, { target: { value: "29,00" } })
    expect(amount).toHaveProperty("value", "29,00")

    await userEvent.click(screen.getByRole("button", { name: "save" }))

    expect(screen.getByLabelText("Amount USD:monthly")).toHaveProperty(
      "value",
      "29.00"
    )
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("still reports a bad amount on the add path and adds a valid one", async () => {
    const onChange = vi.fn()
    render(<PlanPrices value={{}} onChange={onChange} copy={copy} />)

    await userEvent.type(screen.getByLabelText("Currency"), "EGP")
    await userEvent.type(screen.getByLabelText("Amount"), "29,00")
    await userEvent.click(screen.getByRole("button", { name: "Add price" }))

    expect(screen.getByRole("alert").textContent).toBe(copy.invalidAmount)
    expect(onChange).not.toHaveBeenCalled()

    await userEvent.clear(screen.getByLabelText("Amount"))
    await userEvent.type(screen.getByLabelText("Amount"), "29.00")
    await userEvent.click(screen.getByRole("button", { name: "Add price" }))

    const sent = onChange.mock.calls.at(-1)?.[0] as PriceMap
    expect(sent["EGP:monthly"]?.amountMinor).toBe(2900)
  })
})
