import { useTranslation } from "react-i18next"

import { allowedSessionStatusTargets } from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import type { TrainingSessionStatus } from "../types.js"
import type {
  SessionFormCopy,
  UpdateSessionFormCopy,
} from "./session-form-types.js"

export function useSessionFormCopy(mode: "create"): SessionFormCopy
export function useSessionFormCopy(
  mode: "update",
  status: TrainingSessionStatus
): UpdateSessionFormCopy
export function useSessionFormCopy(
  mode: "create" | "update",
  status?: TrainingSessionStatus
): SessionFormCopy | UpdateSessionFormCopy {
  const { t } = useTranslation("training")
  const { getSessionStatusLabel } = useTrainingLabels()
  const base = {
    validation: {
      courseRequired: t("validation.courseRequired"),
      dateTimeRequired: t("validation.dateTimeRequired"),
      endAfterStart: t("validation.endAfterStart"),
    },
    title: t(`session.${mode}.title`),
    description: t(`session.${mode}.description`),
    course: {
      label: t("fields.courseId.label"),
      placeholder: t("fields.courseId.placeholder"),
    },
    titleEn: {
      label: t("fields.titleEn.label"),
      placeholder: t("fields.titleEn.placeholder"),
    },
    titleAr: {
      label: t("fields.titleAr.label"),
      placeholder: t("fields.titleAr.placeholder"),
    },
    startsAt: {
      label: t("fields.startsAt.label"),
      placeholder: t("fields.startsAt.placeholder"),
    },
    endsAt: {
      label: t("fields.endsAt.label"),
      placeholder: t("fields.endsAt.placeholder"),
    },
    location: {
      label: t("fields.location.label"),
      placeholder: t("fields.location.placeholder"),
    },
    capacity: {
      label: t("fields.capacity.label"),
      placeholder: t("fields.capacity.placeholder"),
    },
    trainerEmployee: {
      label: t("fields.trainerEmployeeId.label"),
      placeholder: t("fields.trainerEmployeeId.placeholder"),
    },
    trainerName: {
      label: t("fields.trainerName.label"),
      placeholder: t("fields.trainerName.placeholder"),
    },
    submit: t(`session.${mode}.submitLabel`),
    submitting: t(`session.${mode}.submittingLabel`),
  }
  if (mode === "update") {
    return {
      ...base,
      status: {
        label: t("fields.status.label"),
        placeholder: t("fields.status.placeholder"),
      },
      statusOptions: allowedSessionStatusTargets(status ?? "DRAFT").map(
        (value) => ({ value, label: getSessionStatusLabel(value) })
      ),
    }
  }
  return base
}
