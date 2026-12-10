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
} from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useHireApplicationMutation } from "../recruitment-api.js"
import type { ApplicationDto } from "../types.js"

const HireApplicationFormSchema = z.object({
  firstNameEn: z.string().trim().min(1).max(100),
  lastNameEn: z.string().trim().min(1).max(100),
  firstNameAr: z.string().trim().min(1).max(100),
  lastNameAr: z.string().trim().min(1).max(100),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.string().uuid().nullable().optional(),
  branchId: z.string().uuid().nullable().optional(),
  managerId: z.string().uuid().nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
})

type HireApplicationFormInput = z.input<typeof HireApplicationFormSchema>
type HireApplicationFormValues = z.output<typeof HireApplicationFormSchema>

export type HireApplicationDialogProps = {
  orgId: string
  application: ApplicationDto
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (application: ApplicationDto, employeeId: string) => void
}

/**
 * Hire an application (D-REC-8): creates a DRAFT employee exactly once,
 * idempotent by application id. Only from stage OFFER; the server refuses
 * any other stage.
 */
export function HireApplicationDialog({
  orgId,
  application,
  open,
  onOpenChange,
  onSuccess,
}: HireApplicationDialogProps) {
  const { t } = useTranslation("recruitment")
  const [serverError, setServerError] = useState<string | null>(null)
  const hireMutation = useHireApplicationMutation(orgId)

  const form = useForm<HireApplicationFormInput, unknown, HireApplicationFormValues>({
    resolver: zodResolver(HireApplicationFormSchema),
    defaultValues: {
      firstNameEn: "",
      lastNameEn: "",
      firstNameAr: "",
      lastNameAr: "",
      hireDate: "",
      departmentId: null,
      branchId: null,
      managerId: null,
      userId: null,
    },
  })

  const handleSubmit = async (values: HireApplicationFormValues) => {
    setServerError(null)
    try {
      const res = await hireMutation.mutateAsync({
        orgId,
        applicationId: application.id,
        data: {
          firstNameEn: values.firstNameEn,
          lastNameEn: values.lastNameEn,
          firstNameAr: values.firstNameAr,
          lastNameAr: values.lastNameAr,
          hireDate: values.hireDate,
          departmentId: values.departmentId ?? null,
          branchId: values.branchId ?? null,
          managerId: values.managerId ?? null,
          userId: values.userId ?? null,
        },
      })
      const data = res.data as { application: ApplicationDto; employeeId: string }
      onOpenChange(false)
      onSuccess?.(data.application, data.employeeId)
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("application.hire.title")}</DialogTitle>
          <DialogDescription>{t("application.hire.description")}</DialogDescription>
        </DialogHeader>
        <FormShell errorMessage={serverError}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            noValidate
            className="space-y-6"
          >
            <InputField
              control={form.control}
              name="firstNameEn"
              copy={{
                label: t("application.hire.firstNameEn.label"),
                placeholder: t("application.hire.firstNameEn.placeholder"),
              }}
              disabled={hireMutation.isPending}
              placeholder={t("application.hire.firstNameEn.placeholder")}
            />
            <InputField
              control={form.control}
              name="lastNameEn"
              copy={{
                label: t("application.hire.lastNameEn.label"),
                placeholder: t("application.hire.lastNameEn.placeholder"),
              }}
              disabled={hireMutation.isPending}
              placeholder={t("application.hire.lastNameEn.placeholder")}
            />
            <InputField
              control={form.control}
              name="firstNameAr"
              copy={{
                label: t("application.hire.firstNameAr.label"),
                placeholder: t("application.hire.firstNameAr.placeholder"),
              }}
              disabled={hireMutation.isPending}
              placeholder={t("application.hire.firstNameAr.placeholder")}
            />
            <InputField
              control={form.control}
              name="lastNameAr"
              copy={{
                label: t("application.hire.lastNameAr.label"),
                placeholder: t("application.hire.lastNameAr.placeholder"),
              }}
              disabled={hireMutation.isPending}
              placeholder={t("application.hire.lastNameAr.placeholder")}
            />
            <InputField
              control={form.control}
              name="hireDate"
              type="date"
              copy={{
                label: t("application.hire.hireDate.label"),
                placeholder: t("application.hire.hireDate.placeholder"),
              }}
              disabled={hireMutation.isPending}
              placeholder={t("application.hire.hireDate.placeholder")}
            />
            <SubmitButton pending={hireMutation.isPending}>
              {hireMutation.isPending
                ? t("application.hire.submitting")
                : t("application.hire.submit")}
            </SubmitButton>
          </form>
        </FormShell>
      </DialogContent>
    </Dialog>
  )
}
