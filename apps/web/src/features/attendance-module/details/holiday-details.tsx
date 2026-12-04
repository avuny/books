import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { HolidayButton } from "../forms/index.js"
import {
  useDeleteHolidayMutation,
  useHoliday,
  useHolidayAbilities,
  useHolidayCalendarNames,
} from "../attendance-api.js"
import { getHolidayDisplayName } from "../lib/attendance-preview.js"
import {
  HolidayDetailsView,
  type HolidayDetailsViewCopy,
} from "./holiday-details-view.js"

export type HolidayDetailsProps = {
  orgId: string
  holidayId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function HolidayDetails({
  orgId,
  holidayId,
  onBack,
}: HolidayDetailsProps) {
  const { t, i18n } = useTranslation("attendance")
  const { holiday, isLoading, error } = useHoliday(orgId, holidayId)
  const abilities = useHolidayAbilities(orgId)
  const { getHolidayCalendarName } = useHolidayCalendarNames(orgId)

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const deleteMutation = useDeleteHolidayMutation(orgId)

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(iso))
    } catch {
      return iso
    }
  }

  const handleDelete = async () => {
    if (!holiday) return
    setDeleteError(null)
    try {
      await deleteMutation.mutateAsync({
        orgId,
        holidayId: holiday.id,
      })
      setIsDeleteOpen(false)
      onBack?.()
    } catch (e) {
      setDeleteError(parseApiError(e).message || null)
    }
  }

  const copy: HolidayDetailsViewCopy = {
    backLabel: t("holiday.details.back"),
    calendarLabel: t("fields.calendar.label"),
    dateLabel: t("fields.date.label"),
    nameEnLabel: t("fields.nameEn.label"),
    nameArLabel: t("fields.nameAr.label"),
    paidLabel: t("fields.paid.label"),
    createdLabel: t("holiday.details.createdAt"),
    updatedLabel: t("holiday.details.updatedAt"),
    unknownCalendar: t("holiday.table.unknownCalendar"),
  }

  const actions = holiday ? (
    <>
      {abilities.canUpdate ? (
        <HolidayButton orgId={orgId} holidayId={holiday.id} />
      ) : null}
      {abilities.canDelete ? (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setDeleteError(null)
            setIsDeleteOpen(true)
          }}
          disabled={deleteMutation.isPending}
        >
          {t("actions.delete")}
        </Button>
      ) : null}
    </>
  ) : undefined

  return (
    <>
      <HolidayDetailsView
        holiday={holiday}
        isLoading={isLoading}
        errorMessage={error ? parseApiError(error).message : null}
        copy={copy}
        calendarName={
          holiday?.calendarId
            ? getHolidayCalendarName(holiday.calendarId)
            : null
        }
        paidLabel={
          holiday ? (holiday.paid ? t("labels.yes") : t("labels.no")) : ""
        }
        createdAt={holiday ? formatDate(holiday.createdAt) : ""}
        updatedAt={holiday ? formatDate(holiday.updatedAt) : ""}
        onBack={onBack}
        actions={actions}
      />

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={(open) => {
          setIsDeleteOpen(open)
          if (!open) setDeleteError(null)
        }}
        title={t("holiday.delete.title")}
        description={
          deleteError ??
          t("holiday.delete.description", {
            name: holiday ? getHolidayDisplayName(holiday) : "",
          })
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        isLoading={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
