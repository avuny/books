"use client"

import * as React from "react"
import { Delete } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import {
  evaluateExpression,
  type EvaluateExpressionErrorCode,
  type EvaluateExpressionOptions,
} from "./lib/evaluate-expression"

export type CalculatorKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | "+"
  | "-"
  | "*"
  | "/"
  | "("
  | ")"

export type CalculatorCopy = {
  /** Accessible name for the calculator panel. */
  title: string
  expressionLabel: string
  resultLabel: string
  apply: string
  cancel: string
  clear: string
  backspace: string
  /** Accessible names for the keypad. Defaults to the visible character. */
  keyLabels?: Partial<Record<CalculatorKey, string>>
  errors: Partial<Record<EvaluateExpressionErrorCode, string>> & {
    fallback: string
  }
}

export type CalculatorProps = {
  /** Seeded expression. Only pass a value already known to be a plain decimal. */
  initialExpression?: string
  copy: CalculatorCopy
  onApply: (value: string) => void
  onCancel: () => void
  maxFractionDigits?: EvaluateExpressionOptions["maxFractionDigits"]
  disabled?: boolean
  autoFocus?: boolean
  className?: string
}

type KeypadButtonProps = {
  label: string
  onPress: () => void
  disabled?: boolean
  className?: string
  variant?: React.ComponentProps<typeof Button>["variant"]
  children: React.ReactNode
}

function KeypadButton({
  label,
  onPress,
  disabled = false,
  className,
  variant,
  children,
}: KeypadButtonProps) {
  return (
    <Button
      type="button"
      variant={variant ?? "outline"}
      aria-label={label}
      disabled={disabled}
      onClick={onPress}
      className={cn("h-8 min-w-8 px-0 text-base", className)}
    >
      {children}
    </Button>
  )
}

/**
 * Standalone calculator panel. Owns expression editing, preview and validation.
 * It has no form, locale or feature dependency; every user-facing string comes
 * from `copy`.
 */
export function Calculator({
  initialExpression = "",
  copy,
  onApply,
  onCancel,
  maxFractionDigits,
  disabled = false,
  autoFocus = false,
  className,
}: CalculatorProps) {
  const [expression, setExpression] = React.useState(initialExpression)
  const inputRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus()
    }
  }, [autoFocus])

  const trimmed = expression.trim()
  const evaluation = React.useMemo(() => {
    if (trimmed === "") {
      return null
    }
    return evaluateExpression(expression, { maxFractionDigits })
  }, [expression, trimmed, maxFractionDigits])

  const result = evaluation?.ok ? evaluation.value : undefined
  const canApply = !disabled && result !== undefined
  const errorMessage =
    evaluation && !evaluation.ok
      ? (copy.errors[evaluation.error] ?? copy.errors.fallback)
      : undefined

  const insert = (key: CalculatorKey) => {
    if (disabled) return
    setExpression((current) => {
      // A lone zero is a placeholder, not a digit the user typed: a field that seeded "0" and a
      // first key of 5 must read 5, not 05 (#1529). Operators still append to it.
      if (current === "0" && /^[0-9]$/.test(key)) return key
      if (current === "0" && key === ".") return "0."
      return current + key
    })
  }

  const clear = () => {
    if (disabled) return
    setExpression("")
  }

  const backspace = () => {
    if (disabled) return
    setExpression((current) => current.slice(0, -1))
  }

  const apply = () => {
    if (!canApply || result === undefined) return
    onApply(result)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return

    // Enter belongs to the focused button when there is one: it must activate that button (Apply
    // applies once through its own click, Cancel cancels, a digit inserts), rather than being
    // swallowed by the panel and turned into Apply (agent-007's ask 7696914828 on #1522). Every
    // other key stays with the panel, because a focused keypad button claims only Enter and Space,
    // so guarding Backspace, Delete or the characters would drop them (#1522 review, 7714196458).
    const target = event.target as HTMLElement | null
    const onButton = Boolean(target?.closest("button"))

    if (event.key === "Enter") {
      if (onButton) return
      event.preventDefault()
      event.stopPropagation()
      apply()
      return
    }

    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
      return
    }

    if (event.key === "Backspace") {
      event.preventDefault()
      backspace()
      return
    }

    if (event.key === "Delete") {
      event.preventDefault()
      clear()
      return
    }

    const isKey = /^[0-9.+\-*/()]$/.test(event.key) && event.key.length === 1
    if (isKey) {
      event.preventDefault()
      insert(event.key as CalculatorKey)
    }
  }

  const keyLabel = (key: CalculatorKey) => copy.keyLabels?.[key] ?? key

  return (
    <div
      role="group"
      aria-label={copy.title}
      data-slot="calculator"
      className={cn("flex w-60 flex-col gap-1.5", className)}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={inputRef}
        role="textbox"
        aria-readonly="true"
        aria-label={copy.expressionLabel}
        tabIndex={disabled ? -1 : 0}
        dir="ltr"
        className={cn(
          "min-h-8 rounded-md border border-input bg-transparent px-2 py-1 text-end font-mono text-base outline-none",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "rtl:text-end",
          disabled && "opacity-50"
        )}
      >
        {expression || "\u00a0"}
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-label={copy.resultLabel}
        dir="ltr"
        className="min-h-5 text-end font-mono text-sm text-muted-foreground"
      >
        {errorMessage ? (
          <span className="text-destructive">{errorMessage}</span>
        ) : (
          (result ?? "\u00a0")
        )}
      </div>

      <div className="grid grid-cols-4 gap-1">
        <KeypadButton
          label={keyLabel("(")}
          onPress={() => insert("(")}
          disabled={disabled}
        >
          (
        </KeypadButton>
        <KeypadButton
          label={keyLabel(")")}
          onPress={() => insert(")")}
          disabled={disabled}
        >
          )
        </KeypadButton>
        <KeypadButton
          label={copy.backspace}
          onPress={backspace}
          disabled={disabled}
          className="text-muted-foreground"
        >
          <Delete className="size-4" aria-hidden />
        </KeypadButton>
        <KeypadButton
          label={copy.clear}
          onPress={clear}
          disabled={disabled}
          className="text-muted-foreground"
        >
          C
        </KeypadButton>

        {(["7", "8", "9"] as CalculatorKey[]).map((key) => (
          <KeypadButton
            key={key}
            label={keyLabel(key)}
            onPress={() => insert(key)}
            disabled={disabled}
          >
            {key}
          </KeypadButton>
        ))}
        <KeypadButton
          label={keyLabel("/")}
          onPress={() => insert("/")}
          disabled={disabled}
        >
          ÷
        </KeypadButton>

        {(["4", "5", "6"] as CalculatorKey[]).map((key) => (
          <KeypadButton
            key={key}
            label={keyLabel(key)}
            onPress={() => insert(key)}
            disabled={disabled}
          >
            {key}
          </KeypadButton>
        ))}
        <KeypadButton
          label={keyLabel("*")}
          onPress={() => insert("*")}
          disabled={disabled}
        >
          ×
        </KeypadButton>

        {(["1", "2", "3"] as CalculatorKey[]).map((key) => (
          <KeypadButton
            key={key}
            label={keyLabel(key)}
            onPress={() => insert(key)}
            disabled={disabled}
          >
            {key}
          </KeypadButton>
        ))}
        <KeypadButton
          label={keyLabel("-")}
          onPress={() => insert("-")}
          disabled={disabled}
        >
          −
        </KeypadButton>

        <KeypadButton
          label={keyLabel("0")}
          onPress={() => insert("0")}
          disabled={disabled}
          className="col-span-2"
        >
          0
        </KeypadButton>
        <KeypadButton
          label={keyLabel(".")}
          onPress={() => insert(".")}
          disabled={disabled}
        >
          .
        </KeypadButton>
        <KeypadButton
          label={keyLabel("+")}
          onPress={() => insert("+")}
          disabled={disabled}
        >
          +
        </KeypadButton>
      </div>

      <div className="flex items-center justify-end gap-1.5">
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={disabled}
        >
          {copy.cancel}
        </Button>
        <Button type="button" onClick={apply} disabled={!canApply}>
          {copy.apply}
        </Button>
      </div>
    </div>
  )
}
