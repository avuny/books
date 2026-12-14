import * as React from "react"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm, useFieldArray } from "react-hook-form"

import type { CalculatorCopy } from "@workspace/ui/blocks/calculator"
import { CalculatorField } from "./calculator-field"

const calculatorCopy: CalculatorCopy = {
  title: "Calculator",
  expressionLabel: "Expression",
  resultLabel: "Result",
  apply: "Apply",
  cancel: "Cancel",
  clear: "Clear",
  backspace: "Backspace",
  keyLabels: { "*": "multiply", "/": "divide", "-": "minus", "+": "plus" },
  errors: {
    fallback: "Invalid expression",
    "divide-by-zero": "Cannot divide by zero",
  },
}

const fieldCopy = {
  label: "Quantity",
  placeholder: "0",
  description: "Counted quantity",
  required: true,
}

type Values = { quantity: string; other: string }

function Harness({
  defaults = { quantity: "", other: "untouched" },
  disabled = false,
  readOnly = false,
  withError = false,
  onSubmit = () => {},
}: {
  defaults?: Values
  disabled?: boolean
  readOnly?: boolean
  withError?: boolean
  onSubmit?: () => void
}) {
  const form = useForm<Values>({ defaultValues: defaults })

  React.useEffect(() => {
    if (withError) {
      form.setError("quantity", {
        type: "manual",
        message: "Quantity is required",
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const values = form.watch()

  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <CalculatorField
        control={form.control}
        name="quantity"
        copy={fieldCopy}
        calculatorCopy={calculatorCopy}
        disabled={disabled}
        readOnly={readOnly}
      />
      <input aria-label="other field" {...form.register("other")} />
      <output data-testid="values">{JSON.stringify(values)}</output>
      <button type="submit">Save</button>
    </form>
  )
}

const values = () =>
  JSON.parse(screen.getByTestId("values").textContent ?? "{}") as Values
const trigger = () => screen.getByRole("button", { name: "Calculator" })
const panel = () => screen.getByRole("group", { name: "Calculator" })

async function openCalculator(user: ReturnType<typeof userEvent.setup>) {
  await user.click(trigger())
}

describe("CalculatorField", () => {
  it("opens the calculator from the trailing trigger", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    expect(
      screen.queryByRole("textbox", { name: "Expression" })
    ).not.toBeInTheDocument()
    await openCalculator(user)
    expect(
      screen.getByRole("textbox", { name: "Expression" })
    ).toBeInTheDocument()
  })

  it("leaves the field unchanged until Apply, then writes only the bound name", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await openCalculator(user)
    await user.click(screen.getByRole("button", { name: "6" }))
    await user.click(screen.getByRole("button", { name: "multiply" }))
    await user.click(screen.getByRole("button", { name: "7" }))
    expect(values()).toEqual({ quantity: "", other: "untouched" })

    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(values()).toEqual({ quantity: "42", other: "untouched" })
    expect(
      screen.queryByRole("textbox", { name: "Expression" })
    ).not.toBeInTheDocument()
  })

  it("preserves the value on Cancel", async () => {
    const user = userEvent.setup()
    render(<Harness defaults={{ quantity: "12", other: "untouched" }} />)
    await openCalculator(user)
    await user.click(screen.getByRole("button", { name: "Clear" }))
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(values().quantity).toBe("12")
  })

  it("preserves the value on Escape", async () => {
    const user = userEvent.setup()
    render(<Harness defaults={{ quantity: "12", other: "untouched" }} />)
    await openCalculator(user)
    await user.click(screen.getByRole("button", { name: "5" }))
    fireEvent.keyDown(panel(), { key: "Escape" })
    expect(values().quantity).toBe("12")
  })

  it("keeps manual typing working", async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(screen.getByRole("textbox", { name: /Quantity/ }), "7.5")
    expect(values().quantity).toBe("7.5")
  })

  it("seeds the current value and applies the canonical result", async () => {
    const user = userEvent.setup()
    render(<Harness defaults={{ quantity: "10", other: "untouched" }} />)
    await openCalculator(user)
    expect(
      screen.getByRole("textbox", { name: "Expression" })
    ).toHaveTextContent("10")
    await user.click(screen.getByRole("button", { name: "divide" }))
    await user.click(screen.getByRole("button", { name: "4" }))
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(values().quantity).toBe("2.5")
  })

  it("does not reinterpret a formatted value as an expression", async () => {
    const user = userEvent.setup()
    render(<Harness defaults={{ quantity: "1,234.50", other: "untouched" }} />)
    await openCalculator(user)
    expect(
      screen.getByRole("textbox", { name: "Expression" })
    ).not.toHaveTextContent("1,234.50")
  })

  it("cannot open when disabled or read-only", () => {
    const { unmount } = render(<Harness disabled />)
    expect(trigger()).toBeDisabled()
    unmount()

    render(<Harness readOnly />)
    expect(trigger()).toBeDisabled()
  })

  it("keeps the label, required mark, description and validation error", () => {
    render(<Harness withError />)
    expect(screen.getByText("Quantity")).toBeInTheDocument()
    expect(screen.getByText("*")).toBeInTheDocument()
    expect(screen.getByText("Counted quantity")).toBeInTheDocument()
    expect(screen.getByText("Quantity is required")).toBeInTheDocument()
  })

  it("cannot submit the form from a keypad click", async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)
    await openCalculator(user)
    await user.click(screen.getByRole("button", { name: "9" }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("writes only the targeted row in a field array", async () => {
    const user = userEvent.setup()

    function ArrayHarness() {
      const form = useForm<{ lines: Array<{ quantity: string }> }>({
        defaultValues: { lines: [{ quantity: "" }, { quantity: "" }] },
      })
      const { fields } = useFieldArray({ control: form.control, name: "lines" })
      const watched = form.watch()
      return (
        <form>
          {fields.map((field, index) => (
            <CalculatorField
              key={field.id}
              control={form.control}
              name={`lines.${index}.quantity`}
              copy={{ label: `Quantity ${index + 1}` }}
              calculatorCopy={calculatorCopy}
            />
          ))}
          <output data-testid="array-values">{JSON.stringify(watched)}</output>
        </form>
      )
    }

    render(<ArrayHarness />)
    await user.click(screen.getAllByRole("button", { name: "Calculator" })[0])
    await user.click(screen.getByRole("button", { name: "8" }))
    await user.click(screen.getByRole("button", { name: "Apply" }))
    const parsed = JSON.parse(
      screen.getByTestId("array-values").textContent ?? "{}"
    )
    expect(parsed.lines).toEqual([{ quantity: "8" }, { quantity: "" }])
  })
})
