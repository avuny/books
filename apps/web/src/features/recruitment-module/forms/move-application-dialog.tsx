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

import { allowedApplicationStages } from "../lib/recruitment-transitions.js"
import { useRecruitmentLabels } from "../lib/use-recruitment-labels.js"
import { useMoveApplicationMutation } from "../recruitment-api.js"
import { APPLICATION_STAGES } from "../types.js"
import type { ApplicationDto, ApplicationStage } from "../types.js"

const MoveApplicationFormSchema = z.object({
  stage: z.enum(APPLICATION_STAGES),
  reason: z.string().max(1000).nullable().optional(),
})

type MoveApplicationFormInput = z.input<typeof MoveApplicationFormSchema>
type MoveApplicationFormValues = z.output<typeof MoveApplicationFormSchema>

export type MoveApplicationDialogProps = {
  orgId: string
  application: ApplicationDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (application: ApplicationDto) => void
}

/**
 * Move an application to the next stage (D-REC-7). REJECTED requires a
 * reason — the server refuses without one (422). The stage list only
 * offers the transitions the server accepts from the current stage.
 */
export function MoveApplicationDialog({
  orgId,
  application,
  open,
  onOpenChange,
  onSuccess,
}: MoveApplicationDialogProps) {
  const { t } = useTranslation("recruitment")
  const [serverError, setServerError] = useState<string | null>(null)
  const moveMutation = useMoveApplicationMutation(orgId)
  const { getApplicationStageLabel } = useRecruitmentLabels()

  const allowed = allowedApplicationStages(application.stage)
  const form = useForm<
    MoveApplicationFormInput,
    unknown,
    MoveApplicationFormValues
  >({
    resolver: zodResolver(MoveApplicationFormSchema),
    defaultValues: { stage: allowed[0], reason: null },
  })
  const selectedStage = form.watch("stage")

  const handleSubmit = async (values: MoveApplicationFormValues) => {
    setServerError(null)
    try {
      const res = await moveMutation.mutateAsync({
        orgId,
        applicationId: application.id,
        data: {
          stage: values.stage,
          reason: values.reason ?? null,
        },
      })
      onOpenChange(false)
      onSuccess?.(res.data as ApplicationDto)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="sr-only">
          <DialogTitle>{t("application.move.title")}</DialogTitle>
          <DialogDescription>
            {t("application.move.description")}
          </DialogDescription>
        </DialogHeader>
        <FormShell
          title={t("application.move.title")}
          description={t("application.move.description")}
          errorMessage={serverError}
        >
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <SelectField
              control={form.control}
              name="stage"
              copy={{
                label: t("fields.applicationStage.label"),
                placeholder: t("fields.applicationStage.placeholder"),
              }}
              options={allowed.map((stage: ApplicationStage) => ({
                value: stage,
                label: getApplicationStageLabel(stage),
              }))}
              disabled={moveMutation.isPending}
            />
            {selectedStage === "REJECTED" ? (
              <InputField
                control={form.control}
                name="reason"
                copy={{
                  label: t("fields.rejectionReason.label"),
                  placeholder: t("fields.rejectionReason.placeholder"),
                }}
                disabled={moveMutation.isPending}
              />
            ) : null}
            <SubmitButton
              loading={moveMutation.isPending}
              label={t("application.move.submitLabel")}
              loadingLabel={t("application.move.submittingLabel")}
            />
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
