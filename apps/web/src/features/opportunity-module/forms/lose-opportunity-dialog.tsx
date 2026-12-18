import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { FormShell, InputField, SubmitButton } from "@workspace/ui/blocks/form"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import type { FieldCopy } from "@workspace/ui/blocks/types"

import {
  normalizeOpportunity,
  useLoseOpportunityMutation,
} from "../opportunity-api.js"
import type { LoseOpportunityInput, OpportunityDto } from "../types.js"
import { createLoseOpportunityFormSchema } from "./lose-opportunity-form-schema.js"
import {
  opportunityValidationCopy,
  type OpportunityFormValidationStrings,
} from "./opportunity-form-validation.js"

/** Localized strings for the lose-deal dialog. */
export type LoseOpportunityFormCopy = {
  title: string
  description: string
  reason: FieldCopy
  submitLabel: string
  submittingLabel: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: OpportunityFormValidationStrings
}

export type LoseOpportunityFormProps = {
  copy: LoseOpportunityFormCopy
  onSubmit: (values: LoseOpportunityInput) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function LoseOpportunityForm({
  copy,
  onSubmit,
  isPending,
  errorMessage,
}: LoseOpportunityFormProps) {
  const form = useForm<LoseOpportunityInput>({
    resolver: zodResolver(createLoseOpportunityFormSchema(copy.validation)),
    defaultValues: { reason: "" },
  })

  return (
    <FormShell
      title={copy.title}
      description={copy.description}
      errorMessage={errorMessage}
    >
      <form
        onSubmit={form.handleSubmit((values) => onSubmit(values))}
        noValidate
        className="space-y-6"
      >
        <InputField
          control={form.control}
          name="reason"
          copy={copy.reason}
          type="text"
          autoComplete="off"
          autoFocus
          disabled={isPending}
        />
        <SubmitButton
          className="w-full"
          loading={isPending}
          label={copy.submitLabel}
          loadingLabel={copy.submittingLabel}
        />
      </form>
    </FormShell>
  )
}

export type LoseOpportunityDialogProps = {
  orgId: string
  opportunity: OpportunityDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opportunity: OpportunityDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function LoseOpportunityDialog({
  orgId,
  opportunity,
  open,
  onOpenChange,
  onSuccess,
}: LoseOpportunityDialogProps) {
  const { t } = useTranslation("opportunity")
  const [serverError, setServerError] = useState<string | null>(null)
  const loseMutation = useLoseOpportunityMutation(orgId)
  const close = () => onOpenChange(false)

  const handleSubmit = async (values: LoseOpportunityInput) => {
    setServerError(null)
    try {
      const response = await loseMutation.mutateAsync({
        orgId,
        opportunityId: opportunity.id,
        data: values,
      })
      close()
      onSuccess?.(normalizeOpportunity(response.data))
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("lose.title")}</DialogTitle>
          <DialogDescription>
            {t("lose.description", { name: opportunity.title })}
          </DialogDescription>
        </DialogHeader>

        <LoseOpportunityForm
          key={`${opportunity.id}:${opportunity.stage}`}
          copy={{
            title: t("lose.title"),
            description: t("lose.description", { name: opportunity.title }),
            reason: {
              label: t("fields.lostReason.label"),
              placeholder: t("fields.lostReason.placeholder"),
            },
            submitLabel: t("lose.submitLabel"),
            submittingLabel: t("lose.submittingLabel"),
            validation: opportunityValidationCopy(t),
          }}
          onSubmit={handleSubmit}
          isPending={loseMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
