import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { AsyncComboboxField } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { NativeSelect, NativeSelectOption } from "@workspace/ui/components/native-select"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { currencyDigits } from "../sales-order-module/lib"

import {
  addToCart,
  buildPosSale,
  cartTotals,
  formatMinor,
  lineFigures,
  type CartLine,
} from "./cart"
import {
  fetchSaleItem,
  useCreatePosSaleMutation,
  useItemSource,
  usePartyOptions,
  usePosDefaults,
  usePosLocations,
} from "./pos-sale-api"
import { ReceiptDialog } from "./receipt-dialog"

type Props = { orgId: string; onOpenHistory?: () => void }

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`)

/**
 * Quick sale: pick items, choose cash or card, charge. One request makes the order, delivery, invoice and payment.
 * The idempotency key is made once per sale and reused on every retry, so pressing the button again after a
 * temporary failure resumes the same sale and never charges twice.
 */
export function NewSale({ orgId, onOpenHistory }: Props) {
  const { t, i18n } = useTranslation("pos-sale")
  const comboboxCopy = useAsyncComboboxCopy()
  const itemSource = useItemSource(orgId)
  const customerSource = usePartyOptions(orgId, "CUSTOMER")
  const { currency } = usePosDefaults(orgId)
  const digits = useMemo(() => currencyDigits(currency ?? "USD"), [currency])
  const [warehouseId, setWarehouseId] = useState("")
  const { warehouses, activeWarehouse, locations } = usePosLocations(orgId, warehouseId)
  const [locationId, setLocationId] = useState("")
  const effectiveLocation = locationId && locations.some((l) => l.value === locationId) ? locationId : (locations[0]?.value ?? "")

  const [cart, setCart] = useState<CartLine[]>([])
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH")
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(false)
  const [doneSaleId, setDoneSaleId] = useState<string | null>(null)
  const keyRef = useRef(newKey())
  const mutation = useCreatePosSaleMutation(orgId)

  const picker = useForm<{ itemId: string; customerId: string }>({ defaultValues: { itemId: "", customerId: "" } })
  const customerId = useWatch({ control: picker.control, name: "customerId" })

  const add = useCallback(
    async (itemId: string) => {
      const item = await fetchSaleItem(orgId, itemId)
      picker.setValue("itemId", "")
      if (!item) return
      setCart((prev) =>
        addToCart(prev, {
          key: newKey(),
          itemId,
          name: item.name,
          unitId: item.unitId,
          unitLabel: item.unitLabel,
          qty: "1",
          price: item.sellingPrice ?? "",
          discount: "0",
        })
      )
      // A different cart is a different sale: the old key must not be reused for changed contents.
      keyRef.current = newKey()
      setRetry(false)
    },
    [orgId, picker]
  )

  useEffect(() => {
    const sub = picker.watch((values, { name }) => {
      if (name === "itemId" && values.itemId) void add(values.itemId)
    })
    return () => sub.unsubscribe()
  }, [picker, add])

  const patch = (key: string, p: Partial<CartLine>) => {
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)))
    keyRef.current = newKey()
    setRetry(false)
  }
  const remove = (key: string) => {
    setCart((prev) => prev.filter((l) => l.key !== key))
    keyRef.current = newKey()
    setRetry(false)
  }

  const totals = cartTotals(cart, digits)
  const money = (v: bigint) => formatMinor(v, digits, i18n.language)

  const submit = async () => {
    setError(null)
    const body = buildPosSale({
      lines: cart,
      digits,
      locationId: effectiveLocation,
      customerId: customerId || null,
      method,
      idempotencyKey: keyRef.current,
    })
    if (!body) {
      setError(t("ui.invalidLine"))
      return
    }
    try {
      const res = await mutation.mutateAsync({ orgId, data: body })
      setDoneSaleId((res as { data?: { id?: string } }).data?.id ?? null)
    } catch (e) {
      const parsed = parseApiError(e)
      setError(parsed.message || null)
      // A temporary failure keeps the key: the next press resumes the same sale.
      setRetry(true)
    }
  }

  const startNew = () => {
    setDoneSaleId(null)
    setCart([])
    setError(null)
    setRetry(false)
    keyRef.current = newKey()
    picker.reset({ itemId: "", customerId: "" })
  }

  const pending = mutation.isPending
  const canCharge = cart.length > 0 && totals.valid && Boolean(effectiveLocation) && !pending

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
        {onOpenHistory ? (
          <Button variant="outline" onClick={onOpenHistory}>{t("ui.historyAction")}</Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <AsyncComboboxField
            control={picker.control}
            name="itemId"
            copy={{ label: t("ui.addItem"), placeholder: t("ui.addItemPlaceholder") }}
            comboboxCopy={comboboxCopy}
            source={itemSource}
            disabled={pending}
          />

          <div className="flex flex-col gap-2" data-testid="pos-cart">
            {cart.length === 0 ? (
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">{t("ui.emptyCart")}</div>
            ) : (
              cart.map((l) => {
                const f = lineFigures(l, digits)
                return (
                  <div key={l.key} className="grid grid-cols-12 items-end gap-2 rounded-md border p-3">
                    <div className="col-span-12 flex items-center justify-between gap-2 sm:col-span-4">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{l.name}</div>
                        <div className="text-xs text-muted-foreground">{l.unitLabel}</div>
                      </div>
                    </div>
                    <label className="col-span-4 text-xs sm:col-span-2">
                      {t("ui.qtyColumn")}
                      <Input inputMode="decimal" dir="ltr" value={l.qty} onChange={(e) => patch(l.key, { qty: e.target.value })} disabled={pending} aria-label={t("ui.qtyColumn")} />
                    </label>
                    <label className="col-span-4 text-xs sm:col-span-2">
                      {t("ui.priceColumn")}
                      <Input inputMode="decimal" dir="ltr" value={l.price} onChange={(e) => patch(l.key, { price: e.target.value })} disabled={pending} aria-label={t("ui.priceColumn")} />
                    </label>
                    <label className="col-span-4 text-xs sm:col-span-2">
                      {t("ui.discountColumn")}
                      <Input inputMode="decimal" dir="ltr" value={l.discount} onChange={(e) => patch(l.key, { discount: e.target.value })} disabled={pending} aria-label={t("ui.discountColumn")} />
                    </label>
                    <div className="col-span-8 text-end text-sm font-semibold sm:col-span-1" dir="ltr">{f ? money(f.net) : "-"}</div>
                    <div className="col-span-4 text-end sm:col-span-1">
                      <Button variant="ghost" size="sm" onClick={() => remove(l.key)} disabled={pending} aria-label={t("ui.remove")}>{t("ui.remove")}</Button>
                    </div>
                    {l.price === "" ? <p className="col-span-12 text-xs text-destructive">{t("ui.noPrice")}</p> : null}
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 rounded-md border p-4 lg:sticky lg:top-4 lg:self-start">
          <AsyncComboboxField
            control={picker.control}
            name="customerId"
            copy={{ label: t("ui.customer"), placeholder: t("ui.customerPlaceholder") }}
            comboboxCopy={comboboxCopy}
            source={customerSource}
            disabled={pending}
          />

          {warehouses.length > 1 || locations.length > 1 ? (
            <div className="grid grid-cols-1 gap-2">
              {warehouses.length > 1 ? (
                <NativeSelect value={activeWarehouse} onChange={(e) => { setWarehouseId(e.target.value); setLocationId("") }} aria-label={t("ui.location")}>
                  {warehouses.map((w) => <NativeSelectOption key={w.value} value={w.value}>{w.label}</NativeSelectOption>)}
                </NativeSelect>
              ) : null}
              {locations.length > 1 ? (
                <NativeSelect value={effectiveLocation} onChange={(e) => setLocationId(e.target.value)} aria-label={t("ui.location")}>
                  {locations.map((l) => <NativeSelectOption key={l.value} value={l.value}>{l.label}</NativeSelectOption>)}
                </NativeSelect>
              ) : null}
            </div>
          ) : null}
          {!effectiveLocation && warehouses.length > 0 ? <p className="text-xs text-destructive">{t("ui.noLocation")}</p> : null}

          <div>
            <div className="mb-1 text-sm font-medium">{t("ui.payment")}</div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("ui.payment")}>
              {(["CASH", "CARD"] as const).map((m) => (
                <Button key={m} type="button" role="radio" aria-checked={method === m} variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)} disabled={pending}>
                  {m === "CASH" ? t("ui.cash") : t("ui.card")}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between"><span>{t("ui.subtotal")}</span><span dir="ltr">{money(totals.subtotal)}</span></div>
            {totals.discount > 0n ? <div className="flex justify-between"><span>{t("ui.discount")}</span><span dir="ltr">-{money(totals.discount)}</span></div> : null}
            <div className="flex justify-between text-lg font-bold"><span>{t("ui.total")}</span><span dir="ltr">{money(totals.total)} {currency ?? ""}</span></div>
          </div>

          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          {retry && !error ? <p className="text-sm text-muted-foreground">{t("ui.retryHint")}</p> : null}
          {retry && error ? <p className="text-xs text-muted-foreground">{t("ui.retryHint")}</p> : null}

          <Button size="lg" onClick={submit} disabled={!canCharge} loading={pending}>
            {pending ? t("ui.charging") : t("ui.charge", { amount: `${money(totals.total)} ${currency ?? ""}`.trim() })}
          </Button>
        </div>
      </div>

      <ReceiptDialog orgId={orgId} saleId={doneSaleId} completed onClose={startNew} onNewSale={startNew} />
    </div>
  )
}
