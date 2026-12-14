import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { Calculator, type CalculatorCopy } from "./calculator"

const copy: CalculatorCopy = {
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
    "empty-expression": "Enter an expression",
  },
}

function renderCalculator(
  props: Partial<React.ComponentProps<typeof Calculator>> = {}
) {
  const onApply = vi.fn()
  const onCancel = vi.fn()
  render(
    <Calculator copy={copy} onApply={onApply} onCancel={onCancel} {...props} />
  )
  return { onApply, onCancel }
}

const panel = () => screen.getByRole("group", { name: "Calculator" })
const expression = () => screen.getByRole("textbox", { name: "Expression" })
const result = () => screen.getByRole("status", { name: "Result" })

describe("Calculator", () => {
  it("seeds a valid current value and previews it", () => {
    renderCalculator({ initialExpression: "1+2" })
    expect(expression()).toHaveTextContent("1+2")
    expect(result()).toHaveTextContent("3")
  })

  it("appends keypad input and updates the preview", async () => {
    const user = userEvent.setup()
    renderCalculator()
    await user.click(screen.getByRole("button", { name: "7" }))
    await user.click(screen.getByRole("button", { name: "multiply" }))
    await user.click(screen.getByRole("button", { name: "8" }))
    expect(expression()).toHaveTextContent("7*8")
    expect(result()).toHaveTextContent("56")
  })

  it("replaces a seeded leading zero instead of extending it", async () => {
    const user = userEvent.setup()
    renderCalculator({ initialExpression: "0" })
    await user.click(screen.getByRole("button", { name: "5" }))
    expect(expression()).toHaveTextContent("5")
    expect(expression()).not.toHaveTextContent("05")
  })

  it("keeps a decimal point on a seeded zero and appends after it", async () => {
    const user = userEvent.setup()
    renderCalculator({ initialExpression: "0" })
    await user.click(screen.getByRole("button", { name: "." }))
    expect(expression()).toHaveTextContent("0.")
    await user.click(screen.getByRole("button", { name: "5" }))
    expect(expression()).toHaveTextContent("0.5")
  })

  it("still appends an operator to a seeded zero", async () => {
    const user = userEvent.setup()
    renderCalculator({ initialExpression: "0" })
    await user.click(screen.getByRole("button", { name: "plus" }))
    expect(expression()).toHaveTextContent("0+")
  })

  it("clears and backspaces the expression", async () => {
    const user = userEvent.setup()
    renderCalculator({ initialExpression: "12" })
    await user.click(screen.getByRole("button", { name: "Backspace" }))
    expect(expression()).toHaveTextContent("1")
    await user.click(screen.getByRole("button", { name: "Clear" }))
    expect(expression()).not.toHaveTextContent("1")
  })

  it("shows the supplied message for an incomplete expression and disables Apply", async () => {
    const user = userEvent.setup()
    renderCalculator()
    await user.click(screen.getByRole("button", { name: "1" }))
    await user.click(screen.getByRole("button", { name: "plus" }))
    expect(result()).toHaveTextContent("Invalid expression")
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled()
  })

  it("shows the divide-by-zero message and cannot apply", async () => {
    const user = userEvent.setup()
    renderCalculator()
    await user.click(screen.getByRole("button", { name: "1" }))
    await user.click(screen.getByRole("button", { name: "divide" }))
    await user.click(screen.getByRole("button", { name: "0" }))
    expect(result()).toHaveTextContent("Cannot divide by zero")
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled()
  })

  it("applies exactly one canonical decimal string", async () => {
    const user = userEvent.setup()
    const { onApply } = renderCalculator({ initialExpression: "0.1+0.2" })
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith("0.3")
  })

  it("cancels without emitting a value", async () => {
    const user = userEvent.setup()
    const { onApply, onCancel } = renderCalculator({ initialExpression: "5*5" })
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onApply).not.toHaveBeenCalled()
  })

  it("applies on Enter only when the expression is valid", () => {
    const onApply = vi.fn()
    render(
      <Calculator
        copy={copy}
        onApply={onApply}
        onCancel={vi.fn()}
        initialExpression="2*3"
      />
    )
    fireEvent.keyDown(panel(), { key: "Enter" })
    expect(onApply).toHaveBeenCalledWith("6")

    onApply.mockClear()
    render(
      <Calculator
        copy={copy}
        onApply={onApply}
        onCancel={vi.fn()}
        initialExpression="2*"
      />
    )
    fireEvent.keyDown(screen.getAllByRole("group", { name: "Calculator" })[1], {
      key: "Enter",
    })
    expect(onApply).not.toHaveBeenCalled()
  })

  it("lets a focused button take Enter instead of applying from the panel", async () => {
    const user = userEvent.setup()
    const { onApply, onCancel } = renderCalculator({ initialExpression: "1+1" })

    screen.getByRole("button", { name: "Cancel" }).focus()
    await user.keyboard("{Enter}")
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onApply).not.toHaveBeenCalled()

    screen.getByRole("button", { name: "5" }).focus()
    await user.keyboard("{Enter}")
    expect(onApply).not.toHaveBeenCalled()
    expect(expression()).toHaveTextContent("1+15")

    screen.getByRole("button", { name: "Apply" }).focus()
    await user.keyboard("{Enter}")
    expect(onApply).toHaveBeenCalledTimes(1)
    expect(onApply).toHaveBeenCalledWith("16")
  })

  it("keeps Backspace, Delete and typed characters working while a keypad button has focus", async () => {
    const user = userEvent.setup()
    renderCalculator({ initialExpression: "12" })

    screen.getByRole("button", { name: "5" }).focus()
    await user.keyboard("{Backspace}")
    expect(expression()).toHaveTextContent("1")

    screen.getByRole("button", { name: "5" }).focus()
    await user.keyboard("5")
    expect(expression()).toHaveTextContent("15")

    screen.getByRole("button", { name: "5" }).focus()
    await user.keyboard("{Delete}")
    expect(expression()).not.toHaveTextContent("1")
  })

  it("disables every keypad button when the panel is disabled", () => {
    renderCalculator({ initialExpression: "1+1", disabled: true })
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled()
    }
  })

  it("cancels on Escape", () => {
    const onCancel = vi.fn()
    render(
      <Calculator
        copy={copy}
        onApply={vi.fn()}
        onCancel={onCancel}
        initialExpression="1"
      />
    )
    fireEvent.keyDown(panel(), { key: "Escape" })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("accepts keyboard digits and operators", () => {
    renderCalculator({ initialExpression: "" })
    fireEvent.keyDown(panel(), { key: "9" })
    fireEvent.keyDown(panel(), { key: "+" })
    fireEvent.keyDown(panel(), { key: "1" })
    expect(expression()).toHaveTextContent("9+1")
    expect(result()).toHaveTextContent("10")
  })

  it("does not submit a surrounding form on Enter", () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Calculator
          copy={copy}
          onApply={vi.fn()}
          onCancel={vi.fn()}
          initialExpression="1+1"
        />
      </form>
    )
    fireEvent.keyDown(panel(), { key: "Enter" })
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("uses non-submit buttons with accessible names", () => {
    renderCalculator({ initialExpression: "1" })
    const buttons = screen.getAllByRole("button")
    expect(buttons.length).toBeGreaterThan(10)
    for (const button of buttons) {
      expect(button).toHaveAttribute("type", "button")
      expect(button).toHaveAccessibleName()
    }
  })

  it("keeps the expression and result left-to-right under Arabic copy", () => {
    renderCalculator({
      initialExpression: "1+2",
      copy: {
        ...copy,
        title: "الحاسبة",
        expressionLabel: "التعبير",
        resultLabel: "النتيجة",
        apply: "تطبيق",
        cancel: "إلغاء",
        clear: "مسح",
        backspace: "حذف",
      },
    })
    expect(screen.getByRole("textbox", { name: "التعبير" })).toHaveAttribute(
      "dir",
      "ltr"
    )
    expect(screen.getByRole("status", { name: "النتيجة" })).toHaveAttribute(
      "dir",
      "ltr"
    )
  })

  it("cannot be edited or applied while disabled", async () => {
    const user = userEvent.setup()
    const { onApply } = renderCalculator({
      initialExpression: "1+1",
      disabled: true,
    })
    await user.click(screen.getByRole("button", { name: "Apply" }))
    expect(onApply).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled()
  })
})
