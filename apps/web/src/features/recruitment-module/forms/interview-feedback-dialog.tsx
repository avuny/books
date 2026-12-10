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
  SubmitButton,
  TextareaField,
} from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useSubmitInterviewFeedbackMutation } from "../recruitment-api.js"

const FeedbackFormSchema = z.object({
  score: z.coerce.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
})

type FeedbackFormInput = z.input<typeof FeedbackFormSchema>
type FeedbackFormValues = z.output<typeof FeedbackFormSchema>

export type InterviewFeedbackDialogProps = {
  orgId: string
  interviewId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/**
 * Submit interview feedback (D-REC-5, D-REC-22): one feedback per
 * interviewer, append-only — no update. The server refuses a second
 * feedback from the same interviewer and hides feedback from
 * non-interviewers.
 */
export function InterviewFeedbackDialog({
  orgId,
  interviewId,
  open,
  onOpenChange,
  onSuccess,
}: InterviewFeedbackDialogProps) {
  const { t } = useTranslation("recruitment")
  const [serverError, setServerError] = useState<string | null>(null)
  const submitMutation = useSubmitInterviewFeedbackMutation(orgId)

  const form = useForm<FeedbackFormInput, unknown, FeedbackFormValues>({
    resolver: zodResolver(FeedbackFormSchema),
    defaultValues: { score: null, notes: null },
  })

  const handleSubmit = async (values: FeedbackFormValues) => {
    setServerError(null)
    try {
      await submitMutation.mutateAsync({
        orgId,
        interviewId,
        data: {
          score: values.score ?? null,
          notes: values.notes ?? null,
        },
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("interview.feedback.title")}</DialogTitle>
          <DialogDescription>{t("interview.feedback.description")}</DialogDescription>
        </DialogHeader>
        <FormShell errorMessage={serverError}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <InputField
              control={form.control}
              name="score"
              type="number"
              copy={{
                label: t("interview.feedback.score.label"),
                placeholder: t("interview.feedback.score.placeholder"),
              }}
              disabled={submitMutation.isPending}
              placeholder={t("interview.feedback.score.placeholder")}
            />
            <TextareaField
              control={form.control}
              name="notes"
              copy={{
                label: t("interview.feedback.notes.label"),
                placeholder: t("interview.feedback.notes.placeholder"),
              }}
              disabled={submitMutation.isPending}
              placeholder={t("interview.feedback.notes.placeholder")}
            />
            <SubmitButton pending={submitMutation.isPending}>
              {submitMutation.isPending
                ? t("interview.feedback.submitting")
                : t("interview.feedback.submit")}
            </SubmitButton>
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
