import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { z } from "@avuny/zod"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  FormShell,
  InputField,
  SelectField,
  SubmitButton,
} from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useRecordOfferOutcomeMutation } from "../recruitment-api.js"
import { OFFER_OUTCOMES } from "../types.js"
import type { OfferDto, OfferOutcome } from "../types.js"

const RecordOfferOutcomeFormSchema = z.object({
  outcome: z.enum(OFFER_OUTCOMES),
  note: z.string().max(1000).nullable().optional(),
})

type RecordOfferOutcomeFormInput = z.input<typeof RecordOfferOutcomeFormSchema>
type RecordOfferOutcomeFormValues = z.output<
  typeof RecordOfferOutcomeFormSchema
>

export type RecordOfferOutcomeDialogProps = {
  orgId: string
  offer: OfferDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (offer: OfferDto) => void
}

/**
 * Record an offer outcome (D-REC-24): SENT → ACCEPTED | DECLINED | EXPIRED.
 * The server refuses from any other status.
 */
export function RecordOfferOutcomeDialog({
  orgId,
  offer,
  open,
  onOpenChange,
  onSuccess,
}: RecordOfferOutcomeDialogProps) {
  const { t } = useTranslation("recruitment")
  const [serverError, setServerError] = useState<string | null>(null)
  const recordMutation = useRecordOfferOutcomeMutation(orgId)

  const form = useForm<
    RecordOfferOutcomeFormInput,
    unknown,
    RecordOfferOutcomeFormValues
  >({
    resolver: zodResolver(RecordOfferOutcomeFormSchema),
    defaultValues: { outcome: "ACCEPTED", note: null },
  })

  const handleSubmit = async (values: RecordOfferOutcomeFormValues) => {
    setServerError(null)
    try {
      const res = await recordMutation.mutateAsync({
        orgId,
        offerId: offer.id,
        data: {
          outcome: values.outcome,
          note: values.note ?? null,
        },
      })
      onOpenChange(false)
      onSuccess?.(res.data as OfferDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("offer.recordOutcome.title")}</DialogTitle>
          <DialogDescription>
            {t("offer.recordOutcome.description")}
          </DialogDescription>
        </DialogHeader>
        <FormShell
          title={t("offer.recordOutcome.title")}
          description={t("offer.recordOutcome.description")}
          errorMessage={serverError}
        >
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <SelectField
              control={form.control}
              name="outcome"
              copy={{
                label: t("fields.outcome.label"),
                placeholder: t("fields.outcome.placeholder"),
              }}
              options={OFFER_OUTCOMES.map((outcome: OfferOutcome) => ({
                value: outcome,
                label: t(`labels.offerOutcomes.${outcome}`),
              }))}
              disabled={recordMutation.isPending}
            />
            <InputField
              control={form.control}
              name="note"
              copy={{
                label: t("fields.outcomeNote.label"),
                placeholder: t("fields.outcomeNote.placeholder"),
              }}
              disabled={recordMutation.isPending}
            />
            <SubmitButton
              loading={recordMutation.isPending}
              label={t("offer.recordOutcome.submitLabel")}
              loadingLabel={t("offer.recordOutcome.submittingLabel")}
            />
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
