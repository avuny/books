import { useTranslation } from "react-i18next"
import {
  BATCH_STATUSES,
  SHELF_LIFE_UNITS,
  type BatchStatus,
  type ShelfLifeUnit,
} from "@avuny/contracts"
import type { SelectOption } from "@workspace/ui/blocks/form"
import type { FieldCopy } from "@workspace/ui/blocks/types"

import type { BatchFormErrors } from "./batch-form-schema"
import type { BatchListStatus } from "./types"

export type BatchFormCopy = {
  title: string
  description: string
  submitLabel: string
  submittingLabel: string
  number: FieldCopy
  manufacturedOn: FieldCopy
  expiresOn: FieldCopy
  shelfLifeValue: FieldCopy
  shelfLifeUnit: FieldCopy
  notes: FieldCopy
  shelfLifeUnitOptions: SelectOption[]
  validation: BatchFormErrors
}

export type BatchListCopy = {
  searchPlaceholder: string
  searchClear: string
  statusFilterLabel: string
  newBatch: string
  emptyTitle: string
  emptyDescription: string
  none: string
  columns: {
    number: string
    status: string
    manufacturedOn: string
    expiresOn: string
    shelfLife: string
    notes: string
  }
  statusLabel: (status: BatchStatus) => string
  statusFilterOptions: SelectOption[]
  shelfLifeUnitLabels: Record<ShelfLifeUnit, string>
  pagination: {
    previous: string
    next: string
    summary: (args: { from: number; to: number; total: number }) => string
    pageOf: (page: number, pageCount: number) => string
  }
}

const FILTER_STATUSES: readonly BatchListStatus[] = ["all", ...BATCH_STATUSES]

/** Localized strings for the create-batch form. */
export function useBatchFormCopy(): BatchFormCopy {
  const { t } = useTranslation("batch")

  return {
    title: t("create.title"),
    description: t("create.description"),
    submitLabel: t("create.submitLabel"),
    submittingLabel: t("create.submittingLabel"),
    number: {
      label: t("fields.number.label"),
      placeholder: t("fields.number.placeholder"),
      required: true,
    },
    manufacturedOn: {
      label: t("fields.manufacturedOn.label"),
      description: t("fields.manufacturedOn.description"),
    },
    expiresOn: {
      label: t("fields.expiresOn.label"),
      description: t("fields.expiresOn.description"),
    },
    shelfLifeValue: {
      label: t("fields.shelfLifeValue.label"),
      placeholder: t("fields.shelfLifeValue.placeholder"),
    },
    shelfLifeUnit: { label: t("fields.shelfLifeUnit.label") },
    notes: {
      label: t("fields.notes.label"),
      placeholder: t("fields.notes.placeholder"),
    },
    shelfLifeUnitOptions: SHELF_LIFE_UNITS.map((unit) => ({
      value: unit,
      label: t(`shelfLifeUnits.${unit}`),
    })),
    validation: {
      expiresBeforeManufactured: t("validation.expiresBeforeManufactured"),
      shelfLifePair: t("validation.shelfLifePair"),
    },
  }
}

/** Localized strings for the batches tab: toolbar, table and pagination. */
export function useBatchListCopy(): BatchListCopy {
  const { t } = useTranslation("batch")

  return {
    searchPlaceholder: t("list.searchPlaceholder"),
    searchClear: t("list.searchClear"),
    statusFilterLabel: t("list.statusFilterLabel"),
    newBatch: t("list.newBatch"),
    emptyTitle: t("list.empty.title"),
    emptyDescription: t("list.empty.description"),
    none: t("list.none"),
    columns: {
      number: t("list.columns.number"),
      status: t("list.columns.status"),
      manufacturedOn: t("list.columns.manufacturedOn"),
      expiresOn: t("list.columns.expiresOn"),
      shelfLife: t("list.columns.shelfLife"),
      notes: t("list.columns.notes"),
    },
    statusLabel: (status) => t(`status.${status}`),
    statusFilterOptions: FILTER_STATUSES.map((status) => ({
      value: status,
      label: t(`status.${status}`),
    })),
    shelfLifeUnitLabels: {
      DAY: t("shelfLifeUnits.DAY"),
      MONTH: t("shelfLifeUnits.MONTH"),
      YEAR: t("shelfLifeUnits.YEAR"),
    },
    pagination: {
      previous: t("list.pagination.previous"),
      next: t("list.pagination.next"),
      summary: ({ from, to, total }) =>
        t("list.pagination.summary", { from, to, total }),
      pageOf: (page, pageCount) =>
        t("list.pagination.pageOf", { page, pageCount }),
    },
  }
}
