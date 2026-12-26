import { useMemo } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { useForm } from "react-hook-form"

import {
  createExpenseCategoryFormSchema,
  type ExpenseCategoryFormValues,
} from "./expense-category-form-schema.js"
import type { ExpenseCategoryFormCopy } from "./expense-category-form-types.js"

export interface ExpenseCategoryFormProps {
  copy: ExpenseCategoryFormCopy
  defaultValues: ExpenseCategoryFormValues
  serverError: string | null
  isSubmitting: boolean
  onSubmit: (values: ExpenseCategoryFormValues) => void
  onCancel?: () => void
  /** Show the status picker (update only; creates start DRAFT). */
  showStatus?: boolean
}

export function ExpenseCategoryForm({
  copy,
  defaultValues,
  serverError,
  isSubmitting,
  onSubmit,
  onCancel,
  showStatus = false,
}: ExpenseCategoryFormProps) {
  const form = useForm<ExpenseCategoryFormValues>({
    resolver: zodResolver(
      useMemo(
        () => createExpenseCategoryFormSchema(copy.validation),
        [copy.validation]
      )
    ),
    defaultValues,
    mode: "onSubmit",
  })
  const { control, handleSubmit } = form
  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={serverError}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <InputField control={control} name="code" copy={copy.code} />
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField control={control} name="nameEn" copy={copy.nameEn} />
          <InputField control={control} name="nameAr" copy={copy.nameAr} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            control={control}
            name="descriptionEn"
            copy={copy.descriptionEn}
          />
          <InputField
            control={control}
            name="descriptionAr"
            copy={copy.descriptionAr}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            control={control}
            name="expenseMappingKey"
            copy={copy.expenseMappingKey}
          />
          <InputField
            control={control}
            name="approvalThreshold"
            copy={copy.approvalThreshold}
            inputMode="decimal"
          />
        </div>
        <SelectField
          control={control}
          name="requiresReceipt"
          copy={copy.requiresReceipt}
          options={[
            { value: "yes", label: copy.requiresReceiptYes },
            { value: "no", label: copy.requiresReceiptNo },
          ]}
        />
        {showStatus ? (
          <SelectField
            control={control}
            name="status"
            copy={copy.status}
            options={[
              { value: "DRAFT", label: copy.statusDraft },
              { value: "ACTIVE", label: copy.statusActive },
              { value: "INACTIVE", label: copy.statusInactive },
            ]}
          />
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={isSubmitting}
            >
              {copy.cancelLabel}
            </Button>
          ) : null}
          <SubmitButton
            loading={isSubmitting}
            label={copy.submitLabel}
            loadingLabel={copy.submittingLabel}
          />
        </div>
      </form>
    </FormShell>
  )
}
