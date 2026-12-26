// UI only. No i18n, API, auth or navigation knowledge: copy, state and
// callbacks arrive already resolved from the container/provider.
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Textarea } from "@workspace/ui/components/textarea"

import { BRANCH_TYPES, type BranchFormViewState } from "../lib"
import type { BranchFormField, BranchType } from "../types"

export type BranchFormCopy = {
  createTitle: string
  editTitle: string
  description: string
  name: string
  code: string
  codeHint: string
  type: string
  typeLabels: Record<BranchType, string>
  address: string
  optional: string
  nameRequired: string
  codeRequired: string
  typeInvalid: string
  create: string
  save: string
  saving: string
  cancel: string
}

export type BranchFormViewProps = {
  copy: BranchFormCopy
  state: BranchFormViewState
  onChange: (field: BranchFormField, value: string) => void
  onSubmit: () => void
  onCancel?: () => void
}

function errorText(
  copy: BranchFormCopy,
  field: BranchFormField,
  state: BranchFormViewState
): string | undefined {
  const error = state.fieldErrors[field]
  if (!error) return undefined
  if (error.kind === "server") return error.message
  if (error.kind === "invalid-type") return copy.typeInvalid
  return field === "code" ? copy.codeRequired : copy.nameRequired
}

/**
 * Settings create/edit branch form seam (#665 slice 4): typed fields and
 * the OD-9 descriptive type select behind the typed provider in `../types`.
 * Deliberately unconnected and unmounted until B1 (#658) branch contracts
 * land — submitting only reports values to the provider, and client
 * validation covers required fields only; every other rule is the server's
 * and returns as a localized server error.
 */
export function BranchFormView({
  copy,
  state,
  onChange,
  onSubmit,
  onCancel,
}: BranchFormViewProps) {
  const title = state.mode === "create" ? copy.createTitle : copy.editTitle
  const field = (
    name: BranchFormField,
    label: string,
    control: (
      describedBy: string | undefined,
      invalid: boolean
    ) => React.ReactNode,
    hint?: string
  ) => {
    const error = errorText(copy, name, state)
    const errorId = error ? `branch-form-${name}-error` : undefined
    const hintId = hint ? `branch-form-${name}-hint` : undefined
    const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor={`branch-form-${name}`}>{label}</Label>
        {control(describedBy, error !== undefined)}
        {hint ? (
          <p id={hintId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={errorId} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <form
      data-testid="branch-form"
      data-mode={state.mode}
      aria-label={title}
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <div className="min-w-0">
        <h2 className="text-xl font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>
      {state.formError ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
        >
          {state.formError}
        </p>
      ) : null}
      <fieldset disabled={state.readOnly} className="contents">
        {field("name", copy.name, (describedBy, invalid) => (
          <Input
            id="branch-form-name"
            value={state.values.name}
            onChange={(event) => onChange("name", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            autoComplete="off"
          />
        ))}
        {field(
          "code",
          copy.code,
          (describedBy, invalid) => (
            <Input
              id="branch-form-code"
              value={state.values.code}
              onChange={(event) => onChange("code", event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              autoComplete="off"
              dir="ltr"
            />
          ),
          copy.codeHint
        )}
        {field("type", copy.type, (describedBy, invalid) => (
          <NativeSelect
            id="branch-form-type"
            className="w-full"
            value={state.values.type}
            onChange={(event) => onChange("type", event.target.value)}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
          >
            {BRANCH_TYPES.map((type) => (
              <NativeSelectOption key={type} value={type}>
                {copy.typeLabels[type]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ))}
        {field(
          "address",
          `${copy.address} (${copy.optional})`,
          (describedBy, invalid) => (
            <Textarea
              id="branch-form-address"
              value={state.values.address}
              onChange={(event) => onChange("address", event.target.value)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              rows={3}
            />
          )
        )}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        {/* Enabled while invalid so an attempt surfaces the errors;
            the container only forwards valid values to the provider. */}
        <Button type="submit" disabled={state.readOnly}>
          {state.submitting
            ? copy.saving
            : state.mode === "create"
              ? copy.create
              : copy.save}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            {copy.cancel}
          </Button>
        ) : null}
      </div>
    </form>
  )
}
