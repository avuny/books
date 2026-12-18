import { useMemo, useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  DatePickerField,
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useCreateBatchMutation } from "../batch-api"
import {
  createBatchFormSchema,
  emptyBatchFormValues,
  toCreateBatchInput,
  type BatchFormInput,
  type BatchFormValues,
} from "../batch-form-schema"
import { useBatchFormCopy } from "../use-batch-copy"

type CreateBatchDialogProps = {
  orgId: string
  itemId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The list owns the refetch, so the dialog only reports that a row was added. */
  onCreated?: () => void
}

/**
 * Records one batch for the item: the number, the dates from the label, and the
 * shelf life when the label prints one. The route is find-or-create, so a repeat
 * of the same number with the same details returns the existing batch instead of
 * a second row.
 */
export function CreateBatchDialog({
  orgId,
  itemId,
  open,
  onOpenChange,
  onCreated,
}: CreateBatchDialogProps) {
  const copy = useBatchFormCopy()
  const mutation = useCreateBatchMutation(orgId, itemId)
  const [serverError, setServerError] = useState<string | null>(null)

  const schema = useMemo(
    () => createBatchFormSchema(copy.validation),
    [copy.validation]
  )

  const form = useForm<BatchFormInput, unknown, BatchFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyBatchFormValues(),
  })

  const close = () => {
    setServerError(null)
    form.reset(emptyBatchFormValues())
    onOpenChange(false)
  }

  const handleSubmit = async (values: BatchFormValues) => {
    setServerError(null)
    try {
      await mutation.mutateAsync(toCreateBatchInput(values, itemId))
      form.reset(emptyBatchFormValues())
      onCreated?.()
      onOpenChange(false)
    } catch (e) {
      // 409 is the same number stored with different details: say so in place.
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true)
        else close()
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <FormShell
          title={copy.title}
          description={copy.description}
          errorMessage={serverError}
        >
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <InputField
              control={form.control}
              name="number"
              copy={copy.number}
              type="text"
              autoComplete="off"
              autoFocus
              disabled={mutation.isPending}
            />

            <DatePickerField
              control={form.control}
              name="manufacturedOn"
              copy={copy.manufacturedOn}
              clearable
              disabled={mutation.isPending}
            />

            <DatePickerField
              control={form.control}
              name="expiresOn"
              copy={copy.expiresOn}
              clearable
              disabled={mutation.isPending}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <InputField
                control={form.control}
                name="shelfLifeValue"
                copy={copy.shelfLifeValue}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                disabled={mutation.isPending}
              />
              <SelectField
                control={form.control}
                name="shelfLifeUnit"
                copy={copy.shelfLifeUnit}
                options={copy.shelfLifeUnitOptions}
                placeholder={copy.shelfLifeUnit.label}
                disabled={mutation.isPending}
              />
            </div>

            <InputField
              control={form.control}
              name="notes"
              copy={copy.notes}
              type="text"
              autoComplete="off"
              disabled={mutation.isPending}
            />

            <SubmitButton
              className="w-full"
              loading={mutation.isPending}
              label={copy.submitLabel}
              loadingLabel={copy.submittingLabel}
            />
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
