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
  SelectField,
  SubmitButton,
  TextareaField,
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
  const form = useForm<MoveApplicationFormInput, unknown, MoveApplicationFormValues>({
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
        <DialogHeader>
          <DialogTitle>{t("application.move.title")}</DialogTitle>
          <DialogDescription>{t("application.move.description")}</DialogDescription>
        </DialogHeader>
        <FormShell errorMessage={serverError}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <SelectField
              control={form.control}
              name="stage"
              copy={{
                label: t("application.move.stage.label"),
                placeholder: t("application.move.stage.placeholder"),
              }}
              options={allowed.map((stage: ApplicationStage) => ({
                value: stage,
                label: getApplicationStageLabel(stage),
              }))}
              disabled={moveMutation.isPending}
              placeholder={t("application.move.stage.placeholder")}
            />
            {selectedStage === "REJECTED" ? (
              <TextareaField
                control={form.control}
                name="reason"
                copy={{
                  label: t("application.move.reason.label"),
                  placeholder: t("application.move.reason.placeholder"),
                }}
                disabled={moveMutation.isPending}
                placeholder={t("application.move.reason.placeholder")}
              />
            ) : null}
            <SubmitButton pending={moveMutation.isPending}>
              {moveMutation.isPending
                ? t("application.move.submitting")
                : t("application.move.submit")}
            </SubmitButton>
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
