import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getHolidayDisplayName } from "../lib/attendance-preview.js"
import type { HolidayDto } from "../types.js"

export type HolidayMobileCardCopy = {
  calendarLabel: string
  dateLabel: string
  paidLabel: string
  createdLabel: string
  getCalendarName: (calendarId: string) => string | null
  unknownCalendar: string
  paidYes: string
  paidNo: string
  formatDate: (iso: string) => string
}

export type HolidayMobileCardProps = {
  holiday: HolidayDto
  copy: HolidayMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function HolidayMobileCard({
  holiday,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: HolidayMobileCardProps) {
  return (
    <DataTableMobileCard
      title={getHolidayDisplayName(holiday)}
      fields={[
        {
          label: copy.calendarLabel,
          value:
            copy.getCalendarName(holiday.calendarId) ?? copy.unknownCalendar,
        },
        { label: copy.dateLabel, value: holiday.date },
        {
          label: copy.paidLabel,
          value: holiday.paid ? copy.paidYes : copy.paidNo,
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(holiday.createdAt),
        },
      ]}
      actions={
        <DataTableRowActions
          actions={actions}
          triggerLabel={actionsTriggerLabel}
        />
      }
      onClick={onClick}
    />
  )
}
