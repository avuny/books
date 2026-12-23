import { useState } from "react"
import { Pencil, Power, Star, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useWarehouseOptions } from "@/features/purchase-order-module/purchase-order-api"

import {
  useActivateBomMutation,
  useBom,
  useBomAbilities,
  useBomAvailability,
  useBomCurrencyDigits,
  useBomEstimate,
  useDeactivateBomMutation,
  useDeleteBomMutation,
  useSetBomDefaultMutation,
} from "../bom-api"
import { fromMinorUnits } from "../lib"
import type { BomEstimateResponse } from "../types"
import type { BomAvailabilityView } from "./bom-details-view"
import { BomDetailsView } from "./bom-details-view"

type BomDetailsProps = {
  orgId: string
  bomId: string
  /** The route decides where "Back" goes and where edit lives. */
  onBack?: () => void
  onEdit?: (bomId: string) => void
  /** Called after a successful delete so the route can leave the page. */
  onDeleted?: () => void
}

// Composition only: strings + API behavior wired into the pure view.
export function BomDetails({
  orgId,
  bomId,
  onBack,
  onEdit,
  onDeleted,
}: BomDetailsProps) {
  const { t } = useTranslation("bill-of-materials")
  const { bom, isLoading, error } = useBom(orgId, bomId)
  const abilities = useBomAbilities(orgId)
  const digits = useBomCurrencyDigits(orgId)

  const activateMutation = useActivateBomMutation(orgId)
  const deactivateMutation = useDeactivateBomMutation(orgId)
  const setDefaultMutation = useSetBomDefaultMutation(orgId)
  const deleteMutation = useDeleteBomMutation(orgId)

  const [actionError, setActionError] = useState<string | null>(null)
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError(parseApiError(e).message || null)
    }
  }

  const [estimateQty, setEstimateQty] = useState("")
  const { estimate } = useBomEstimate(
    orgId,
    bomId,
    estimateQty,
    Boolean(bom?.isActive)
  )

  const { options: warehouseOptions } = useWarehouseOptions(orgId)
  const [warehouseId, setWarehouseId] = useState("")
  const effectiveWarehouse = warehouseId || warehouseOptions[0]?.value || ""
  const { availability } = useBomAvailability(orgId, bomId, effectiveWarehouse)

  const formatMoney = (minor: string | null) =>
    minor === null ? "—" : fromMinorUnits(minor, digits)

  return (
    <BomDetailsView
      bom={bom}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      copy={{
        backLabel: t("details.back"),
        outputItemLabel: t("table.outputItem"),
        outputQtyLabel: t("table.outputQty"),
        notesLabel: t("fields.notes.label"),
        statusDefault: t("status.default"),
        statusActive: t("status.active"),
        statusInactive: t("status.inactive"),
        componentsTitle: t("details.components"),
        componentHeader: t("table.component"),
        quantityHeader: t("table.quantity"),
        unitHeader: t("table.unit"),
        scrapHeader: t("table.scrap"),
        inactiveItem: t("details.inactiveItem"),
        costLinesTitle: t("details.costLines"),
        costTypeHeader: t("table.costType"),
        descriptionHeader: t("table.description"),
        amountHeader: t("table.amount"),
        scalesWithQtyHeader: t("table.scalesWithQty"),
        estimateTitle: t("details.estimatePanel"),
        estimateNote: t("details.estimateNote"),
        componentsTotal: t("details.componentsTotal"),
        costsTotal: t("details.costsTotal"),
        totalLabel: t("details.total"),
        perUnit: t("details.perUnit"),
        availabilityTitle: t("details.availability"),
        warehouseLabel: t("details.warehouse"),
        maxBuildable: t("details.maxBuildable"),
        limitingItem: t("details.limitingItem"),
        availableHeader: t("table.available"),
        neededHeader: t("table.needed"),
      }}
      formatMoney={formatMoney}
      estimateQty={estimateQty}
      onEstimateQtyChange={setEstimateQty}
      estimate={estimate ? (estimate as BomEstimateResponse) : null}
      warehouseOptions={warehouseOptions}
      warehouseId={effectiveWarehouse}
      onWarehouseChange={setWarehouseId}
      availability={availability ? (availability as BomAvailabilityView) : null}
      onBack={onBack}
      actionError={actionError}
      actions={
        bom ? (
          <div className="flex flex-wrap gap-2">
            {abilities.canUpdate ? (
              <>
                {onEdit ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onEdit(bom.id)}
                  >
                    <Pencil className="size-4" aria-hidden />
                    {t("actions.edit")}
                  </Button>
                ) : null}
                {bom.isActive && !bom.isDefault ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void act(() =>
                        setDefaultMutation.mutateAsync({ orgId, id: bom.id })
                      )
                    }
                  >
                    <Star className="size-4" aria-hidden />
                    {t("actions.setDefault")}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void act(() =>
                      bom.isActive
                        ? deactivateMutation.mutateAsync({ orgId, id: bom.id })
                        : activateMutation.mutateAsync({ orgId, id: bom.id })
                    )
                  }
                >
                  <Power className="size-4" aria-hidden />
                  {bom.isActive
                    ? t("actions.deactivate")
                    : t("actions.activate")}
                </Button>
              </>
            ) : null}
            {abilities.canDelete ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (window.confirm(t("delete.confirm"))) {
                    void act(async () => {
                      await deleteMutation.mutateAsync({ orgId, id: bom.id })
                      onDeleted?.()
                    })
                  }
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                {t("actions.delete")}
              </Button>
            ) : null}
          </div>
        ) : undefined
      }
    />
  )
}
