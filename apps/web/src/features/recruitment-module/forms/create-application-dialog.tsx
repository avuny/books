import { useState } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { z } from "@avuny/zod"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { FormShell, SelectField, SubmitButton } from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { CheckboxField } from "@/features/lib/forms/checkbox-field.js"

import {
  useApplicantListQuery,
  useCreateApplicationMutation,
} from "../recruitment-api.js"
import type { ApplicationDto } from "../types.js"

const CreateApplicationFormSchema = z.object({
  applicantId: z.string().uuid(),
  consentGiven: z.boolean(),
})

type CreateApplicationFormInput = z.input<typeof CreateApplicationFormSchema>
type CreateApplicationFormValues = z.output<typeof CreateApplicationFormSchema>

export type CreateApplicationDialogProps = {
  orgId: string
  /** The opening the new application attaches the applicant to. */
  openingId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (application: ApplicationDto) => void
}

/**
 * Add an application to an opening (#1434): pick an existing applicant,
 * capture consent (D-REC-12 — the server refuses without it and stamps
 * the applicant's consent flag), and the application enters the pipeline
 * at APPLIED. Duplicate active applications are refused by the server
 * and its message is shown here.
 */
export function CreateApplicationDialog({
  orgId,
  openingId,
  open,
  onOpenChange,
  onSuccess,
}: CreateApplicationDialogProps) {
  const { t } = useTranslation("recruitment")
  const [serverError, setServerError] = useState<string | null>(null)
  const createMutation = useCreateApplicationMutation(orgId)
  const { applicants, isLoading } = useApplicantListQuery(orgId, {
    page: 1,
    pageSize: 100,
    scope: "ACTIVE",
    search: "",
  })

  const form = useForm<
    CreateApplicationFormInput,
    unknown,
    CreateApplicationFormValues
  >({
    resolver: zodResolver(CreateApplicationFormSchema),
    defaultValues: { applicantId: "", consentGiven: false },
  })
  const applicantId = useWatch({ control: form.control, name: "applicantId" })
  const consentGiven = useWatch({ control: form.control, name: "consentGiven" })

  const handleSubmit = async (values: CreateApplicationFormValues) => {
    setServerError(null)
    try {
      const res = await createMutation.mutateAsync({
        orgId,
        data: {
          applicantId: values.applicantId,
          openingId,
          consentGiven: values.consentGiven,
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
          <DialogTitle>{t("application.create.title")}</DialogTitle>
          <DialogDescription>
            {t("application.create.description")}
          </DialogDescription>
        </DialogHeader>
        <FormShell
          title={t("application.create.title")}
          description={t("application.create.description")}
          errorMessage={serverError}
        >
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <SelectField
              control={form.control}
              name="applicantId"
              copy={{
                label: t("fields.applicant.label"),
                placeholder: t("fields.applicant.placeholder"),
              }}
              options={applicants.map((applicant) => ({
                value: applicant.id,
                label: applicant.fullName ?? t("table.unknownName"),
              }))}
              disabled={createMutation.isPending || isLoading}
            />
            {!isLoading && applicants.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("application.create.noApplicants")}
              </p>
            ) : null}
            <CheckboxField
              control={form.control}
              name="consentGiven"
              label={t("fields.consentGiven.label")}
              disabled={createMutation.isPending}
            />
            <SubmitButton
              loading={createMutation.isPending}
              disabled={!applicantId || consentGiven !== true}
              label={t("application.create.submitLabel")}
              loadingLabel={t("application.create.submittingLabel")}
            />
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
