import { useCallback, useEffect, useId, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "@tanstack/react-router"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { canAddStock, stockLevel, trimDecimal } from "./cart"
import {
  lookupSaleOption,
  searchSaleOptions,
  type SaleOption,
  type SaleUnit,
} from "./pos-sale-api"

type Props = {
  orgId: string
  warehouseId?: string
  /** Stock is counted at this location only. */
  locationId?: string
  /** Name of that location, shown under the field so the stock figure has a named source. */
  locationLabel?: string
  disabled?: boolean
  /** Called once an item and unit are settled. */
  onPick: (item: SaleOption, unit: SaleUnit) => void
  /** Incremented by the parent to pull focus back (after an add, after a sale reset). */
  focusSignal: number
}

const DEBOUNCE_MS = 200

type BarcodeDetectorLike = {
  detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]>
}
type BarcodeDetectorCtor = new (opts?: {
  formats?: string[]
}) => BarcodeDetectorLike

function baseUnitOf(item: SaleOption): SaleUnit {
  return (
    item.units.find((u) => u.isBase) ?? {
      unitId: item.baseUnit.id,
      name: item.baseUnit.name,
      symbol: item.baseUnit.symbol,
      factor: "1",
      isBase: true,
      source: "base",
      sellingPrice: null,
    }
  )
}

/**
 * The one field of the sale screen. Type a name or SKU to search, or scan a barcode (a scanner types the code and
 * presses Enter). Enter on an exact barcode or SKU adds the item with no extra tap. An item with several units asks
 * which unit before it is added.
 */
export function OmniField({
  orgId,
  warehouseId,
  locationId,
  locationLabel,
  disabled,
  onPick,
  focusSignal,
}: Props) {
  const { t } = useTranslation(["pos-sale", "item"])
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [options, setOptions] = useState<SaleOption[]>([])
  const [active, setActive] = useState(-1)
  const [unitFor, setUnitFor] = useState<SaleOption | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const seq = useRef(0)

  const focus = useCallback(() => inputRef.current?.focus(), [])
  useEffect(() => {
    focus()
  }, [focusSignal, focus])

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const id = ++seq.current
    const timer = setTimeout(async () => {
      const found = await searchSaleOptions(orgId, q, warehouseId, locationId)
      if (id !== seq.current) return
      setOptions(found)
      setActive(-1)
    }, DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query, orgId, warehouseId, locationId])

  const onQueryChange = (value: string) => {
    setQuery(value)
    setNotFound(false)
    setRefused(null)
    setActive(-1)
    if (!value.trim()) {
      seq.current++
      setOptions([])
      setActive(-1)
    }
  }

  const reset = useCallback(() => {
    seq.current++
    setQuery("")
    setOptions([])
    setActive(-1)
    setUnitFor(null)
    setNotFound(false)
    setRefused(null)
    focus()
  }, [focus])

  const choose = useCallback(
    (item: SaleOption) => {
      // Zero available stock at the sale location refuses the add here (bug #1577), with the
      // same outcome the server would give at Charge (POS_SALE_INSUFFICIENT_STOCK).
      if (!canAddStock(item.stockOnHand, item.isInventoryTracked)) {
        setRefused(t("ui.outOfStockRefused", { name: item.name }))
        setOptions([])
        setActive(-1)
        focus()
        return
      }
      setRefused(null)
      if (item.units.length > 1) {
        setUnitFor(item)
        return
      }
      onPick(item, baseUnitOf(item))
      reset()
    },
    [onPick, reset, t, focus]
  )

  const chooseUnit = (item: SaleOption, unit: SaleUnit) => {
    onPick(item, unit)
    reset()
  }

  const submitCode = useCallback(
    async (raw: string) => {
      const code = raw.trim()
      if (!code) return
      const hit = await lookupSaleOption(orgId, code, warehouseId, locationId)
      if (hit) {
        choose(hit)
        return
      }
      // No exact code: decide from a fresh search, never from a dropdown that may be stale.
      const found = await searchSaleOptions(
        orgId,
        code,
        warehouseId,
        locationId
      )
      if (found.length === 1) {
        choose(found[0]!)
        return
      }
      setOptions(found)
      if (found.length === 0) setNotFound(true)
      else setActive(0)
    },
    [orgId, warehouseId, locationId, choose]
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      if (options.length) setActive((i) => (i + 1) % options.length)
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      if (options.length)
        setActive((i) => (i <= 0 ? options.length - 1 : i - 1))
    } else if (e.key === "Escape") {
      if (unitFor) setUnitFor(null)
      else reset()
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (unitFor) return
      const picked = active >= 0 ? options[active] : undefined
      if (picked) choose(picked)
      else void submitCode(query)
    }
  }

  const canScan =
    typeof window !== "undefined" &&
    "BarcodeDetector" in window &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  const open = !unitFor && (options.length > 0 || notFound)
  const activeId = active >= 0 ? `${listId}-opt-${active}` : undefined

  return (
    <div className="relative flex flex-col gap-1.5" data-testid="pos-omni">
      <label htmlFor={`${listId}-input`} className="text-sm font-medium">
        {t("ui.omniLabel")}
      </label>
      <div className="flex gap-2">
        <Input
          id={`${listId}-input`}
          ref={inputRef}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeId}
          aria-autocomplete="list"
          autoComplete="off"
          autoFocus
          enterKeyHint="go"
          placeholder={t("ui.omniPlaceholder")}
          value={query}
          disabled={disabled}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {canScan ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => setScanning(true)}
            disabled={disabled}
          >
            {t("ui.scan")}
          </Button>
        ) : null}
      </div>

      {locationLabel ? (
        <p className="text-xs text-muted-foreground">
          {t("ui.stockAt", { location: locationLabel })}
        </p>
      ) : null}
      {refused ? (
        <p
          className="text-sm text-destructive"
          role="alert"
          data-testid="pos-omni-refused"
        >
          {refused}
        </p>
      ) : null}

      {unitFor ? (
        <div
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-md border bg-popover p-2 shadow-md"
          role="group"
          aria-label={t("ui.chooseUnit", { name: unitFor.name })}
        >
          <div className="px-2 pb-1 text-sm font-medium">
            {t("ui.chooseUnit", { name: unitFor.name })}
          </div>
          <div className="flex flex-wrap gap-2 p-1">
            {unitFor.units.map((u, i) => (
              <Button
                key={u.unitId}
                type="button"
                variant="outline"
                autoFocus={i === 0}
                onClick={() => chooseUnit(unitFor, u)}
              >
                {u.name}
                {u.isBase ? "" : ` (x${trimDecimal(u.factor)})`}
                {u.source === "global"
                  ? ` · ${t("item:form.unitViaGlobalRule")}`
                  : ""}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setUnitFor(null)
                focus()
              }}
            >
              {t("ui.cancel")}
            </Button>
          </div>
        </div>
      ) : null}

      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("ui.omniLabel")}
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-auto rounded-md border bg-popover shadow-md"
        >
          {options.map((o, i) => {
            const level = stockLevel(o.stockOnHand, o.isInventoryTracked)
            return (
              <li
                key={o.id}
                id={`${listId}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                aria-disabled={level === "out"}
                data-testid="pos-omni-option"
                className={`flex items-center justify-between gap-3 px-3 py-2 text-sm ${level === "out" ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${i === active ? "bg-accent text-accent-foreground" : ""}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{o.name}</span>
                  <span
                    className="block truncate text-xs text-muted-foreground"
                    dir="ltr"
                  >
                    {o.sku ?? o.barcode ?? ""}
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  <span className="block" dir="ltr">
                    {o.sellingPrice
                      ? trimDecimal(o.sellingPrice)
                      : t("ui.noPriceShort")}
                  </span>
                  {o.isInventoryTracked && o.stockOnHand !== null ? (
                    <span
                      className={`block text-xs ${level === "out" ? "text-destructive" : level === "low" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}
                      dir="ltr"
                    >
                      {level === "out"
                        ? t("ui.outOfStock")
                        : t("ui.inStock", { qty: trimDecimal(o.stockOnHand) })}
                    </span>
                  ) : null}
                </span>
              </li>
            )
          })}
          {notFound ? (
            <li
              role="presentation"
              className="flex items-center justify-between gap-3 px-3 py-3 text-sm"
              data-testid="pos-omni-notfound"
            >
              <span role="status">{t("ui.itemNotFound")}</span>
              <Link
                to="/organization/$orgId/items"
                params={{ orgId }}
                className="text-primary underline underline-offset-2"
              >
                {t("ui.createItem")}
              </Link>
            </li>
          ) : null}
        </ul>
      ) : null}

      {scanning ? (
        <ScanOverlay
          onClose={() => {
            setScanning(false)
            focus()
          }}
          onCode={(code) => {
            setScanning(false)
            onQueryChange(code)
            void submitCode(code)
          }}
        />
      ) : null}
    </div>
  )
}

/** Camera scan using the browser BarcodeDetector. Only offered where the browser has it; typing a code always works. */
function ScanOverlay({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void
  onClose: () => void
}) {
  const { t } = useTranslation("pos-sale")
  const videoRef = useRef<HTMLVideoElement>(null)
  const [manual, setManual] = useState("")
  const [failed, setFailed] = useState(false)
  const onCodeRef = useRef(onCode)
  useEffect(() => {
    onCodeRef.current = onCode
  })

  useEffect(() => {
    let stop = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const Ctor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector
    async function run() {
      try {
        if (!Ctor) throw new Error("unsupported")
        const detector = new Ctor({
          formats: [
            "ean_13",
            "ean_8",
            "upc_a",
            "upc_e",
            "code_128",
            "code_39",
            "qr_code",
          ],
        })
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        })
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()
        const tick = async () => {
          if (stop) return
          try {
            const codes = await detector.detect(video)
            const raw = codes[0]?.rawValue
            if (raw) {
              onCodeRef.current(raw)
              return
            }
          } catch {
            // a frame that cannot be read is skipped
          }
          timer = setTimeout(tick, 250)
        }
        void tick()
      } catch {
        setFailed(true)
      }
    }
    void run()
    return () => {
      stop = true
      if (timer) clearTimeout(timer)
      stream?.getTracks().forEach((tr) => tr.stop())
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t("ui.scan")}
    >
      <div className="flex w-full max-w-md flex-col gap-3 rounded-lg bg-background p-4 shadow-lg">
        {failed ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t("ui.scanUnavailable")}
          </p>
        ) : (
          <video
            ref={videoRef}
            className="aspect-video w-full rounded-md bg-black object-cover"
            muted
            playsInline
          />
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (manual.trim()) onCode(manual.trim())
          }}
        >
          <Input
            value={manual}
            onChange={(e) => setManual(e.target.value)}
            placeholder={t("ui.manualCode")}
            aria-label={t("ui.manualCode")}
            dir="ltr"
          />
          <Button type="submit" disabled={!manual.trim()}>
            {t("ui.useCode")}
          </Button>
        </form>
        <Button type="button" variant="outline" onClick={onClose}>
          {t("ui.cancel")}
        </Button>
      </div>
    </div>
  )
}
