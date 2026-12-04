import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  useAssemblyOrderCostBreakdown,
  useAssemblyOrderCurrency,
} from "../assembly-order-api"
import { formatCostPerUnit, formatMinor, formatQty, statusLabel } from "../lib"
import {
  AssemblyCostBreakdownView,
  type AssemblyCostBreakdownData,
} from "./assembly-cost-breakdown-view"

/** R2: materials by component, additional cost by type and the cost per output unit of one order. */
export function AssemblyCostBreakdown({
  orgId,
  orderId,
  onBack,
}: {
  orgId: string
  orderId: string
  onBack: () => void
}) {
  const { t, i18n } = useTranslation("assembly-order")
  const currency = useAssemblyOrderCurrency(orgId)
  const { breakdown, isLoading, error } = useAssemblyOrderCostBreakdown(
    orgId,
    orderId
  )

  const data: AssemblyCostBreakdownData | null = breakdown
    ? {
        number: breakdown.number,
        statusLabel: statusLabel(t, breakdown.status),
        materialCostLabel: formatMinor(
          breakdown.materialCostMinor,
          breakdown.currency ?? currency,
          i18n.language
        ),
        additionalCostLabel: formatMinor(
          breakdown.additionalCostMinor,
          breakdown.currency ?? currency,
          i18n.language
        ),
        totalCostLabel: formatMinor(
          breakdown.totalCostMinor,
          breakdown.currency ?? currency,
          i18n.language
        ),
        outputQtyLabel: formatQty(breakdown.outputBaseQty),
        costPerUnitLabel:
          breakdown.costPerUnitMinor === null
            ? t("reports.cost.noUnitCost")
            : formatCostPerUnit(
                breakdown.costPerUnitMinor,
                breakdown.currency ?? currency,
                i18n.language
              ),
        components: breakdown.components.map((component, index) => ({
          key: `${component.itemId}-${index}`,
          itemLabel: component.itemName ?? component.itemId,
          baseQtyLabel: formatQty(component.baseQty),
          valueLabel: formatMinor(
            component.valueMinor,
            breakdown.currency ?? currency,
            i18n.language
          ),
        })),
        additionalCosts: breakdown.additionalCosts.map((cost, index) => ({
          key: `${cost.costTypeId}-${index}`,
          costTypeLabel: cost.costTypeName ?? cost.costTypeId,
          noteLabel: cost.description ?? "—",
          amountLabel: formatMinor(
            cost.amountMinor,
            breakdown.currency ?? currency,
            i18n.language
          ),
        })),
      }
    : null

  return (
    <AssemblyCostBreakdownView
      copy={{
        title: t("reports.cost.title"),
        description: t("reports.cost.description"),
        component: t("reports.cost.component"),
        baseQty: t("reports.cost.baseQty"),
        value: t("reports.cost.value"),
        costType: t("reports.cost.costType"),
        amount: t("reports.cost.amount"),
        note: t("reports.cost.note"),
        materialCost: t("reports.cost.materialCost"),
        additionalCost: t("reports.cost.additionalCost"),
        totalCost: t("reports.cost.totalCost"),
        outputQty: t("reports.cost.outputQty"),
        costPerUnit: t("reports.cost.costPerUnit"),
        components: t("page.components"),
        costLines: t("page.costLines"),
        empty: t("reports.cost.empty"),
        back: t("page.back"),
      }}
      breakdown={data}
      isLoading={isLoading}
      error={error ? parseApiError(error).message || t("reports.error") : null}
      onBack={onBack}
    />
  )
}
