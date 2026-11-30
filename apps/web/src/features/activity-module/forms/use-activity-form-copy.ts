import { useTranslation } from "react-i18next"

import type { ActivityType } from "../types.js"
import type {
  ActivityFormCopy,
  CancelActivityFormCopy,
  CompleteActivityFormCopy,
} from "./activity-form-types.js"
import { useActivityLabels } from "../lib/use-activity-labels.js"

export function useActivityFormCopy(mode: "create" | "update"): ActivityFormCopy {
  const { t } = useTranslation("activity")
  const { getTypeLabel } = useActivityLabels()
  return {
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    parentKind: {
      label: t("fields.parentKind.label", { defaultValue: "Parent" }),
      placeholder: t("fields.parentKind.placeholder", {
        defaultValue: "Lead or deal",
      }),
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
      options: (["CALL", "EMAIL", "MEETING", "NOTE", "TASK"] as ActivityType[]).map(
        (type) => ({ value: type, label: getTypeLabel(type) }),
      ),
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
  }
}

export function useCompleteActivityFormCopy(): CompleteActivityFormCopy {
  const { t } = useTranslation("activity")
  return {
    title: t("complete.title"),
    description: t("complete.description"),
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
  }
}

export function useCancelActivityFormCopy(): CancelActivityFormCopy {
  const { t } = useTranslation("activity")
  return {
    title: t("cancel.title"),
    description: t("cancel.description"),
    reason: {
      label: t("fields.outcome.label"),
      placeholder: t("fields.outcome.placeholder"),
    },
    submitLabel: t("cancel.submitLabel"),
    submittingLabel: t("cancel.submittingLabel"),
  }
}
