// Composition only: one allocation row of the Receive goods dialog, with a unit selector.
// The parent keeps quantities in base units; this row converts to and from the chosen unit.
import { useEffect, useState } from "react"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import {
  convertQuantityFromBase,
  convertQuantityToBase,
  useItemUnitOptions,
} from "@/features/stock-movement-module"
import { formatQuantity } from "@/lib/format-quantity"

type Props = {
  orgId: string
  itemId: string
  /** The line's transfer unit. Used as the starting unit. */
  defaultUnitId: string
  label: string
  pendingLabel: string
  qtyLabel: string
  pendingBaseQty: string
  baseQty: string
  baseSymbol: string
  onBaseQtyChange: (baseQty: string) => void
}

export function ReceiveRow({
  orgId,
  itemId,
  defaultUnitId,
  label,
  pendingLabel,
  qtyLabel,
  pendingBaseQty,
  baseQty,
  baseSymbol,
  onBaseQtyChange,
}: Props) {
  const { data: units = [] } = useItemUnitOptions(orgId, itemId)
  const [unitId, setUnitId] = useState(defaultUnitId)
  const unit = units.find((u) => u.id === unitId) ?? units.find((u) => u.isBase)
  const factor = unit?.conversionFactor ?? "1"
  const [text, setText] = useState(() => formatQuantity(baseQty))

  // Once the unit list loads, show the starting quantity in the starting unit.
  useEffect(() => {
    if (units.length > 0)
      setText(
        convertQuantityFromBase(
          baseQty,
          units.find((u) => u.id === defaultUnitId)?.conversionFactor ?? "1"
        )
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units.length])

  const onText = (v: string) => {
    setText(v)
    onBaseQtyChange(v.trim() ? convertQuantityToBase(v.trim(), factor) : "0")
  }
  const onUnit = (nextId: string) => {
    const next = units.find((u) => u.id === nextId)
    if (!next) return
    setUnitId(nextId)
    setText(convertQuantityFromBase(baseQty, next.conversionFactor))
  }

  return (
    <div className="grid grid-cols-[1fr_auto_5rem_8rem] items-center gap-3 text-sm">
      <span>{label}</span>
      <span className="text-muted-foreground tabular-nums">
        {pendingLabel}: {convertQuantityFromBase(pendingBaseQty, factor)}{" "}
        {unit?.symbol ?? baseSymbol}
      </span>
      <NativeSelect
        aria-label={qtyLabel}
        value={unit?.id ?? ""}
        onChange={(e) => onUnit(e.target.value)}
        disabled={units.length <= 1}
      >
        {units.map((u) => (
          <NativeSelectOption key={u.id} value={u.id}>
            {u.symbol}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <Input
        inputMode="decimal"
        aria-label={qtyLabel}
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
    </div>
  )
}
