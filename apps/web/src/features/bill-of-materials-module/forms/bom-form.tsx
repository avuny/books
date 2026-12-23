import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { AsyncCombobox } from "@workspace/ui/blocks/form"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { useListAssemblyCostTypes } from "@/api"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import {
  fetchItemUnits,
  useItemSource,
} from "@/features/purchase-order-module/purchase-order-api"

import {
  useBom,
  useBomAbilities,
  useBomCurrencyDigits,
  useCreateBomMutation,
  useUpdateBomMutation,
} from "../bom-api"
import { fromMinorUnits, isValidQty, isValidScrap, toMinorUnits } from "../lib"
import type { BomDetailDto } from "../types"
import type {
  BomCostDraft,
  BomHeaderDraft,
  BomLineDraft,
} from "./bom-form-types"
import { BomFormView, type BomUnitOption } from "./bom-form-view"
import { useBomFormCopy } from "./use-bom-form-copy"

const blankLine = (): BomLineDraft => ({
  itemId: "",
  unitId: "",
  quantity: "1",
  scrapPercent: "0",
})
const blankCost = (): BomCostDraft => ({
  costTypeId: "",
  description: "",
  quantity: "",
  rate: "",
  amount: "",
  scalesWithQty: true,
})
const blankHeader = (): BomHeaderDraft => ({
  code: "",
  name: "",
  outputItemId: "",
  outputUnitId: "",
  outputQty: "1",
  notes: "",
})

type BomFormProps = {
  orgId: string
  /** Omitted on create. */
  bomId?: string
  onSaved: (bomId: string) => void
  onCancel: () => void
}

// Composition only: strings + API behavior wired into the pure form view.
export function BomForm({ orgId, bomId, onSaved, onCancel }: BomFormProps) {
  const { bom, isLoading } = useBom(orgId, bomId ?? "")
  const digits = useBomCurrencyDigits(orgId)

  if (bomId && isLoading) {
    return (
      <div className="grid gap-4" aria-busy>
        <Skeleton className="h-7 w-1/3" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  }

  return (
    <BomFormInner
      key={bomId ?? "new"}
      orgId={orgId}
      bomId={bomId}
      initial={bom}
      digits={digits}
      onSaved={onSaved}
      onCancel={onCancel}
    />
  )
}

type BomFormInnerProps = {
  orgId: string
  bomId?: string
  initial: BomDetailDto | null
  digits: number
  onSaved: (bomId: string) => void
  onCancel: () => void
}

function BomFormInner({
  orgId,
  bomId,
  initial,
  digits,
  onSaved,
  onCancel,
}: BomFormInnerProps) {
  const { t } = useTranslation("item")
  const viaGlobalRuleLabel = t("form.unitViaGlobalRule")
  const copy = useBomFormCopy(bomId ? "update" : "create")
  const abilities = useBomAbilities(orgId)
  const comboboxCopy = useAsyncComboboxCopy()
  const itemSource = useItemSource(orgId)
  const createMutation = useCreateBomMutation(orgId)
  const updateMutation = useUpdateBomMutation(orgId)

  const costTypes = useListAssemblyCostTypes(orgId, {})
  const costTypeOptions = (costTypes.data?.data?.items ?? [])
    .filter((costType) => costType.isActive)
    .map((costType) => ({ value: costType.id, label: costType.name }))

  const [header, setHeader] = useState<BomHeaderDraft>(() =>
    initial
      ? {
          code: initial.code,
          name: initial.name,
          outputItemId: initial.outputItemId,
          outputUnitId: initial.outputUnitId,
          outputQty: initial.outputQty,
          notes: initial.notes ?? "",
        }
      : blankHeader()
  )
  const [lines, setLines] = useState<BomLineDraft[]>(() =>
    initial
      ? initial.lines.map((line) => ({
          itemId: line.itemId,
          unitId: line.unitId,
          quantity: line.quantity,
          scrapPercent: line.scrapPercent,
        }))
      : [blankLine()]
  )
  const [costLines, setCostLines] = useState<BomCostDraft[]>(() =>
    initial
      ? initial.costLines.map((cost) => ({
          costTypeId: cost.costTypeId,
          description: cost.description ?? "",
          quantity: cost.quantity ?? "",
          rate: cost.rateMinor ? fromMinorUnits(cost.rateMinor, digits) : "",
          amount: fromMinorUnits(cost.amountMinor, digits),
          scalesWithQty: cost.scalesWithQty,
        }))
      : []
  )
  const [unitMap, setUnitMap] = useState<Record<string, BomUnitOption[]>>({})
  const [error, setError] = useState<string | null>(null)

  const loadUnits = async (itemId: string): Promise<BomUnitOption[]> => {
    if (!itemId) return []
    if (unitMap[itemId]) return unitMap[itemId]
    const details = await fetchItemUnits(orgId, itemId, viaGlobalRuleLabel)
    setUnitMap((map) => ({ ...map, [itemId]: details.units }))
    return details.units
  }

  // Edit mode: load unit choices for the output item and every component once.
  useEffect(() => {
    if (!initial) return
    const ids = [
      initial.outputItemId,
      ...initial.lines.map((line) => line.itemId),
    ]
    void Promise.all(
      ids.map((id) =>
        fetchItemUnits(orgId, id, viaGlobalRuleLabel).then(
          (details) => [id, details.units] as const
        )
      )
    ).then((pairs) => setUnitMap(Object.fromEntries(pairs)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pending = createMutation.isPending || updateMutation.isPending
  const canWrite = bomId ? abilities.canUpdate : abilities.canCreate

  const handleHeaderChange = (patch: Partial<BomHeaderDraft>) => {
    setHeader((current) => ({ ...current, ...patch }))
    if (patch.outputItemId !== undefined) {
      void loadUnits(patch.outputItemId).then((units) => {
        setHeader((current) =>
          current.outputUnitId || current.outputItemId !== patch.outputItemId
            ? current
            : { ...current, outputUnitId: units[0]?.value ?? "" }
        )
      })
    }
  }

  const save = async () => {
    setError(null)
    if (
      !header.code.trim() ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(header.code.trim())
    ) {
      return setError(copy.invalid)
    }
    if (
      !header.name.trim() ||
      !header.outputItemId ||
      !header.outputUnitId ||
      !isValidQty(header.outputQty)
    ) {
      return setError(copy.invalid)
    }
    for (const line of lines) {
      if (
        !line.itemId ||
        !line.unitId ||
        !isValidQty(line.quantity) ||
        Number(line.quantity) <= 0 ||
        !isValidScrap(line.scrapPercent)
      ) {
        return setError(copy.invalid)
      }
    }
    try {
      const body = {
        code: header.code.trim(),
        name: header.name.trim(),
        outputItemId: header.outputItemId,
        outputUnitId: header.outputUnitId,
        outputQty: header.outputQty.trim(),
        notes: header.notes.trim() || null,
        lines: lines.map((line) => ({
          itemId: line.itemId,
          unitId: line.unitId,
          quantity: line.quantity.trim(),
          scrapPercent: line.scrapPercent.trim(),
        })),
        costLines: costLines
          .filter((cost) => cost.costTypeId)
          .map((cost) => {
            const amountMinor = toMinorUnits(cost.amount || "0", digits)
            const rateMinor = cost.rate.trim()
              ? toMinorUnits(cost.rate, digits)
              : null
            if (
              amountMinor === null ||
              (cost.rate.trim() && rateMinor === null)
            ) {
              throw new Error("invalid")
            }
            return {
              costTypeId: cost.costTypeId,
              description: cost.description.trim() || null,
              quantity: cost.quantity.trim() || null,
              rateMinor,
              amountMinor,
              scalesWithQty: cost.scalesWithQty,
            }
          }),
      }
      if (bomId) {
        await updateMutation.mutateAsync({ orgId, id: bomId, data: body })
        onSaved(bomId)
      } else {
        const response = await createMutation.mutateAsync({ orgId, data: body })
        onSaved(response.data.id)
      }
    } catch (e) {
      setError(parseApiError(e).message || copy.invalid)
    }
  }

  return (
    <BomFormView
      copy={copy}
      isPending={pending}
      errorMessage={error}
      header={header}
      onHeaderChange={handleHeaderChange}
      lines={lines}
      onLineChange={(index, patch) =>
        setLines((current) =>
          current.map((line, i) => (i === index ? { ...line, ...patch } : line))
        )
      }
      onAddLine={() => setLines((current) => [...current, blankLine()])}
      onRemoveLine={(index) =>
        setLines((current) => current.filter((_, i) => i !== index))
      }
      costLines={costLines}
      onCostChange={(index, patch) =>
        setCostLines((current) =>
          current.map((cost, i) => (i === index ? { ...cost, ...patch } : cost))
        )
      }
      onAddCost={() => setCostLines((current) => [...current, blankCost()])}
      onRemoveCost={(index) =>
        setCostLines((current) => current.filter((_, i) => i !== index))
      }
      unitsFor={(itemId) => unitMap[itemId] ?? []}
      costTypeOptions={costTypeOptions}
      renderItemPicker={({ value, onChange, placeholder, disabled }) => (
        <AsyncCombobox
          value={value || null}
          onValueChange={(next) => onChange(next ?? "")}
          source={itemSource}
          copy={comboboxCopy}
          placeholder={placeholder}
          disabled={disabled}
        />
      )}
      onSubmit={save}
      onCancel={onCancel}
      canWrite={canWrite}
    />
  )
}
