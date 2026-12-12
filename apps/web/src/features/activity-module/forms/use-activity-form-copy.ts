import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import type { TFunction } from "i18next"

import type { ActivityType } from "../types.js"
import type { ActivityFormValidationStrings } from "./activity-form-schema.js"
import type {
  ActivityFormCopy,
  CancelActivityFormCopy,
  CompleteActivityFormCopy,
} from "./activity-form-types.js"
import { useActivityLabels } from "../lib/use-activity-labels.js"

/** Validation messages from the activity locale files, already translated. */
function activityValidationCopy(
  t: TFunction<"activity">
): ActivityFormValidationStrings {
  return {
    invalidId: t("validation.invalidId"),
    invalidDate: t("validation.invalidDate"),
    chooseLeadOrDeal: t("validation.chooseLeadOrDeal"),
    followUpTaskDueDate: t("validation.followUpTaskDueDate"),
    followUpTitleRequired: t("validation.followUpTitleRequired"),
    titleTooShort: t("validation.titleTooShort"),
    titleTooLong: t("validation.titleTooLong"),
    bodyTooLong: t("validation.bodyTooLong"),
    outcomeTooLong: t("validation.outcomeTooLong"),
    reasonTooLong: t("validation.reasonTooLong"),
  }
}

export function useActivityFormCopy(
  mode: "create" | "update"
): ActivityFormCopy {
  const { t } = useTranslation("activity")
  const { getTypeLabel } = useActivityLabels()

  // Memoized so the form's schema (built from copy.validation) is rebuilt
  // only when the language or mode changes, not on every render.
  return useMemo<ActivityFormCopy>(
    () => ({
      title: t(`${mode}.title`),
      description: t(`${mode}.description`),
      validation: activityValidationCopy(t),
      parentKind: {
        label: t("fields.parentKind.label"),
        placeholder: t("fields.parentKind.placeholder"),
      },
      lead: {
        label: t("fields.lead.label"),
        placeholder: t("fields.lead.placeholder"),
      },
      opportunity: {
        label: t("fields.opportunity.label"),
        placeholder: t("fields.opportunity.placeholder"),
      },
      type: {
        label: t("fields.type.label"),
        options: (
          ["CALL", "EMAIL", "MEETING", "NOTE", "TASK"] as ActivityType[]
        ).map((type) => ({ value: type, label: getTypeLabel(type) })),
      },
      titleField: {
        label: t("fields.title.label"),
        placeholder: t("fields.title.placeholder"),
      },
      body: {
        label: t("fields.body.label"),
        placeholder: t("fields.body.placeholder"),
      },
      dueAt: { label: t("fields.dueAt.label") },
      assignee: {
        label: t("fields.assignee.label"),
        placeholder: t("fields.assignee.placeholder"),
      },
      submitLabel: t(`${mode}.submitLabel`),
      submittingLabel: t(`${mode}.submittingLabel`),
    }),
    [getTypeLabel, mode, t]
  )
}

export function useCompleteActivityFormCopy(): CompleteActivityFormCopy {
  const { t } = useTranslation("activity")
  return useMemo<CompleteActivityFormCopy>(
    () => ({
      title: t("complete.title"),
      description: t("complete.description"),
      validation: activityValidationCopy(t),
      outcome: {
        label: t("fields.outcome.label"),
        placeholder: t("fields.outcome.placeholder"),
      },
      createFollowUpLabel: t("complete.followUp.title"),
      followUpTitle: {
        label: t("fields.title.label"),
        placeholder: t("fields.title.placeholder"),
      },
      followUpBody: {
        label: t("complete.followUp.body"),
        placeholder: t("fields.body.placeholder"),
      },
      followUpDueAt: { label: t("complete.followUp.dueAt") },
      followUpAssignee: {
        label: t("fields.assignee.label"),
        placeholder: t("fields.assignee.placeholder"),
      },
      submitLabel: t("complete.submitLabel"),
      submittingLabel: t("complete.submittingLabel"),
    }),
    [t]
  )
}

export function useCancelActivityFormCopy(): CancelActivityFormCopy {
  const { t } = useTranslation("activity")
  return useMemo<CancelActivityFormCopy>(
    () => ({
      title: t("cancel.title"),
      description: t("cancel.description"),
      validation: activityValidationCopy(t),
      reason: {
        label: t("fields.outcome.label"),
        placeholder: t("fields.outcome.placeholder"),
      },
      submitLabel: t("cancel.submitLabel"),
      submittingLabel: t("cancel.submittingLabel"),
    }),
    [t]
  )
}
