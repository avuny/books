import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyCostType,
  useAssemblyCostTypeAbilities,
  useAssemblyCostTypeCurrencyDigits,
} from "../assembly-cost-type-api"
import { AssemblyCostTypeButton } from "../forms"
import { fromMinorUnits } from "../lib"
import { AssemblyCostTypeDetailsView } from "./assembly-cost-type-details-view"

type AssemblyCostTypeDetailsProps = {
  orgId: string
  costTypeId: string
  /** The route decides where "Back" goes. */
  onBack?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function AssemblyCostTypeDetails({
  orgId,
  costTypeId,
  onBack,
}: AssemblyCostTypeDetailsProps) {
  const { t, i18n } = useTranslation("assembly-cost-type")
  const { costType, isLoading, error } = useAssemblyCostType(orgId, costTypeId)
  const abilities = useAssemblyCostTypeAbilities(orgId)
  const digits = useAssemblyCostTypeCurrencyDigits(orgId)

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(
      new Date(iso)
    )

  return (
    <AssemblyCostTypeDetailsView
      costType={costType}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      copy={{
        backLabel: t("details.back"),
        kindLabel: t("details.kind"),
        rateLabel: t("details.rate"),
        unitLabel: t("details.unitLabel"),
        statusLabel: t("details.status"),
        expenseAccountLabel: t("details.expenseAccount"),
        notesLabel: t("details.notes"),
        createdLabel: t("details.createdAt"),
        updatedLabel: t("details.updatedAt"),
        defaultHint: t("details.defaultHint"),
      }}
      kindText={costType ? t(`labels.kind.${costType.kind}`) : ""}
      rateText={
        costType?.defaultRateMinor
          ? fromMinorUnits(costType.defaultRateMinor, digits)
          : "—"
      }
      statusText={
        costType
          ? costType.isDefault
            ? t("status.default")
            : costType.isActive
              ? t("status.active")
              : t("status.inactive")
          : ""
      }
      expenseAccountText={
        costType?.expenseAccountCode
          ? `${costType.expenseAccountCode} ${costType.expenseAccountName ?? ""}`.trim()
          : "—"
      }
      createdAt={costType ? formatDate(costType.createdAt) : ""}
      updatedAt={costType ? formatDate(costType.updatedAt) : ""}
      onBack={onBack}
      editAction={
        abilities.canUpdate && costType ? (
          <AssemblyCostTypeButton
            orgId={orgId}
            costTypeId={costTypeId}
            display="icon"
          />
        ) : undefined
      }
    />
  )
}
