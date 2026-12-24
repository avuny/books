import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import {
  formatDateOnly,
  formatDateTime as formatDateTimeWithLocale,
} from "./format-date"
import type {
  InventoryAdjustmentDirection,
  InventoryAdjustmentStatus,
} from "../types"

export function useInventoryAdjustmentLabels() {
  const { t, i18n } = useTranslation("inventory-adjustment")

  const getStatusLabel = useCallback(
    (status: InventoryAdjustmentStatus | string) =>
      t(`labels.status.${status}`, { defaultValue: status }),
    [t]
  )

  const getDirectionLabel = useCallback(
    (direction: InventoryAdjustmentDirection | string) =>
      t(`labels.direction.${direction}`, { defaultValue: direction }),
    [t]
  )

  const getReasonLabel = useCallback(
    (code: string, fallbackName?: string) =>
      t(`labels.reasons.${code}`, { defaultValue: fallbackName ?? code }),
    [t]
  )

  // Dates follow the interface language, not the runtime default (#1262):
  // formatDateOnly without a locale renders in the browser's language, which
  // left every date in this module in English under an Arabic interface.
  const formatDate = useCallback(
    (value: string | null | undefined) => formatDateOnly(value, i18n.language),
    [i18n.language]
  )

  const formatDateTime = useCallback(
    (value: string | null | undefined) =>
      formatDateTimeWithLocale(value, i18n.language),
    [i18n.language]
  )

  return {
    getStatusLabel,
    getDirectionLabel,
    getReasonLabel,
    formatDate,
    formatDateTime,
    locale: i18n.language,
  }
}
