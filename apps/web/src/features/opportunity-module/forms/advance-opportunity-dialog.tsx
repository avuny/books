import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"
import { FormShell, SelectField, SubmitButton } from "@workspace/ui/blocks/form"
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
  useAdvanceOpportunityMutation,
} from "../opportunity-api.js"
import { useOpportunityLabels } from "../lib/use-opportunity-labels.js"
import {
  OPPORTUNITY_OPEN_STAGES,
  type MoveStageInput,
  type OpportunityDto,
  type OpportunityOpenStage,
} from "../types.js"
import { createAdvanceOpportunityFormSchema } from "./advance-opportunity-form-schema.js"
import {
  opportunityValidationCopy,
  type OpportunityFormValidationStrings,
} from "./opportunity-form-validation.js"

/** Localized strings for the move-stage dialog. */
export type AdvanceOpportunityFormCopy = {
  title: string
  description: string
  stage: FieldCopy & {
    options: { value: OpportunityOpenStage; label: string }[]
  }
  submitLabel: string
  submittingLabel: string
  /** Already-translated validation messages; the form builds its schema from these. */
  validation: OpportunityFormValidationStrings
}

export type AdvanceOpportunityFormProps = {
  copy: AdvanceOpportunityFormCopy
  /** Pre-selected stage (e.g. the board column a card was dropped on). */
  initialStage?: OpportunityOpenStage
  onSubmit: (values: MoveStageInput) => void
  isPending: boolean
  /** Already localized. Shown in the form-level alert. */
  errorMessage?: string | null
}

// UI + validation only. No i18n, API, auth or navigation knowledge.
export function AdvanceOpportunityForm({
  copy,
  initialStage,
  onSubmit,
  isPending,
  errorMessage,
}: AdvanceOpportunityFormProps) {
  const form = useForm<MoveStageInput>({
    resolver: zodResolver(createAdvanceOpportunityFormSchema(copy.validation)),
    defaultValues: {
      stage: initialStage ?? copy.stage.options[0]?.value ?? "PROSPECTING",
    },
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
        <SelectField
          control={form.control}
          name="stage"
          copy={copy.stage}
          options={copy.stage.options}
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

export type AdvanceOpportunityDialogProps = {
  orgId: string
  opportunity: OpportunityDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (opportunity: OpportunityDto) => void
  /** Pre-selected stage (e.g. the board column a card was dropped on). */
  initialStage?: OpportunityOpenStage
}

// Composition only: strings + API behavior wired into the pure form.
export function AdvanceOpportunityDialog({
  orgId,
  opportunity,
  open,
  onOpenChange,
  onSuccess,
  initialStage,
}: AdvanceOpportunityDialogProps) {
  const { t } = useTranslation("opportunity")
  const [serverError, setServerError] = useState<string | null>(null)
  const advanceMutation = useAdvanceOpportunityMutation(orgId)
  const { getStageLabel } = useOpportunityLabels()
  const close = () => onOpenChange(false)

  const handleSubmit = async (values: MoveStageInput) => {
    setServerError(null)
    try {
      const response = await advanceMutation.mutateAsync({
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

  const stageOptions = OPPORTUNITY_OPEN_STAGES.filter(
    (stage) => stage !== opportunity.stage
  ).map((value) => ({ value, label: getStageLabel(value) }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t("advance.title")}</DialogTitle>
          <DialogDescription>
            {t("advance.description", { name: opportunity.title })}
          </DialogDescription>
        </DialogHeader>

        <AdvanceOpportunityForm
          key={`${opportunity.id}:${opportunity.stage}:${initialStage ?? ""}`}
          copy={{
            title: t("advance.title"),
            description: t("advance.description", {
              name: opportunity.title,
            }),
            stage: {
              label: t("fields.stage.label"),
              options: stageOptions,
            },
            submitLabel: t("advance.submitLabel"),
            submittingLabel: t("advance.submittingLabel"),
            validation: opportunityValidationCopy(t),
          }}
          initialStage={initialStage}
          onSubmit={handleSubmit}
          isPending={advanceMutation.isPending}
          errorMessage={serverError}
        />
      </DialogContent>
    </Dialog>
  )
}
