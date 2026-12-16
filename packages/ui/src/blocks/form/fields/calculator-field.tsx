"use client"

import * as React from "react"
import { Calculator as CalculatorIcon } from "lucide-react"
import {
  Controller,
  type Control,
  type FieldPath,
  type FieldValues,
} from "react-hook-form"

import {
  Calculator,
  type CalculatorCopy,
} from "@workspace/ui/blocks/calculator"
import type { FieldCopy } from "@workspace/ui/blocks/types"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@workspace/ui/components/input-group"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { cn } from "@workspace/ui/lib/utils"
import { RequiredMark } from "../required-mark"

const PLAIN_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/

/** A seeded expression must already be a plain decimal; formatted text is never reinterpreted. */
export function isPlainDecimal(value: string): boolean {
  return PLAIN_DECIMAL.test(value)
}

export type CalculatorFieldProps<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
> = {
  control: Control<TFieldValues>
  name: TName
  copy: FieldCopy
  calculatorCopy: CalculatorCopy
  disabled?: boolean
  readOnly?: boolean
  className?: string
  autoComplete?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]
  maxFractionDigits?: number
}

/**
 * React Hook Form adapter for the shared Calculator. Owns exactly one
 * Controller and composes the field primitives directly: nesting InputField
 * would create a second Controller for the same name.
 */
export function CalculatorField<
  TFieldValues extends FieldValues = FieldValues,
  TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>({
  control,
  name,
  copy,
  calculatorCopy,
  disabled = false,
  readOnly = false,
  className,
  autoComplete,
  inputMode,
  maxFractionDigits,
}: CalculatorFieldProps<TFieldValues, TName>) {
  const [open, setOpen] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement | null>(null)

  const focusInput = React.useCallback(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const currentValue =
          typeof field.value === "string"
            ? field.value
            : field.value === undefined || field.value === null
              ? ""
              : String(field.value)
        const seed = isPlainDecimal(currentValue) ? currentValue : ""
        const calculatorDisabled = disabled || readOnly

        return (
          <Field data-invalid={fieldState.invalid} className={className}>
            <FieldLabel htmlFor={field.name}>
              {copy.label}
              <RequiredMark required={copy.required} />
            </FieldLabel>

            <Popover
              open={open}
              onOpenChange={(nextOpen) => {
                if (nextOpen) {
                  // Centre the field first: the panel opens below it, and in a tall dialog the field
                  // sits low enough that the popover had to flip up over unrelated fields (#1529).
                  inputRef.current?.scrollIntoView?.({
                    block: "center",
                    behavior: "smooth",
                  })
                } else {
                  focusInput()
                }
                setOpen(nextOpen)
              }}
            >
              <InputGroup>
                <InputGroupInput
                  {...field}
                  ref={(node: HTMLInputElement | null) => {
                    field.ref(node)
                    inputRef.current = node
                  }}
                  id={field.name}
                  value={currentValue}
                  placeholder={copy.placeholder}
                  disabled={disabled}
                  readOnly={readOnly}
                  autoComplete={autoComplete}
                  inputMode={inputMode}
                  aria-invalid={fieldState.invalid}
                />
                <InputGroupAddon align="inline-end">
                  <PopoverTrigger
                    render={
                      <InputGroupButton
                        type="button"
                        size="icon-xs"
                        aria-label={calculatorCopy.title}
                        aria-haspopup="dialog"
                        disabled={calculatorDisabled}
                        className={cn(
                          "text-muted-foreground",
                          calculatorDisabled && "opacity-50"
                        )}
                      />
                    }
                  >
                    <CalculatorIcon className="size-3.5" aria-hidden />
                  </PopoverTrigger>
                </InputGroupAddon>
              </InputGroup>

              <PopoverContent
                align="end"
                side="bottom"
                sideOffset={8}
                className="w-auto p-2"
              >
                <Calculator
                  initialExpression={seed}
                  copy={calculatorCopy}
                  maxFractionDigits={maxFractionDigits}
                  onApply={(value) => {
                    field.onChange(value)
                    field.onBlur()
                    setOpen(false)
                    focusInput()
                  }}
                  onCancel={() => {
                    setOpen(false)
                    focusInput()
                  }}
                />
              </PopoverContent>
            </Popover>

            {copy.description && (
              <FieldDescription>{copy.description}</FieldDescription>
            )}

            {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
          </Field>
        )
      }}
    />
  )
}
