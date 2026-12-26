import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { toast } from "sonner"
import { AsyncComboboxField } from "@workspace/ui/blocks/form"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { currencyDigits } from "../sales-order-module/lib"

import {
  addToCart,
  buildPosSale,
  cartTotals,
  formatMinor,
  lineFigures,
  unitSellingPrice,
  type CartLine,
} from "./cart"
import {
  type SaleOption,
  type SaleUnit,
  useAdvancePosSaleMutation,
  useCreatePosSaleMutation,
  usePartyOptions,
  usePosDefaults,
  usePosLocations,
} from "./pos-sale-api"
import { OmniField } from "./omni-field"
import { ChargeFailure } from "./charge-failure"
import {
  clearCart as clearSavedCart,
  readCart,
  restoreOutcome,
  restoreTargetWarehouse,
  restoreWarehouseGate,
  type StoredCart,
  writeCart,
  type CartStorage,
} from "./cart-persistence"
import { ParkDialog, type ParkChoice } from "./park-dialog"
import { useLeaveGuard } from "@/features/workspace-module/components/use-leave-guard"
import { useModePreferenceMember } from "@/features/workspace-module/workspace-api"
import { afterChargeFailure } from "./charge-outcome"
import { posSaleErrorMessage, posSaleMissingPermission } from "./pos-sale-error"
import { chargeGate } from "./pos-sale-permissions"
import { usePosSaleAbilities } from "./use-pos-sale-abilities"
import { nextStep, type SaleProgress, type SaleStep } from "./pos-sale-steps"
import { ReceiptDialog } from "./receipt-dialog"

type Props = { orgId: string; onOpenHistory?: () => void }

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

/**
 * Quick sale: pick items, choose cash or card, charge. The sale is driven one document at a time (#1549): the
 * create request makes the order, and each advance request makes the delivery, then the invoice, then the
 * payment, because one request that composed all four needed more database round trips than a Worker may make.
 * The idempotency key is made once per sale and reused on every retry, so pressing the button again after a
 * temporary failure resumes the same sale at the step it stopped on and never charges twice.
 */
export function NewSale({ orgId, onOpenHistory }: Props) {
  const { t, i18n } = useTranslation("pos-sale")
  const comboboxCopy = useAsyncComboboxCopy()
  const customerSource = usePartyOptions(orgId, "CUSTOMER")
  const { currency } = usePosDefaults(orgId)
  const digits = useMemo(() => currencyDigits(currency ?? "USD"), [currency])
  const [warehouseId, setWarehouseId] = useState("")
  const {
    warehouses,
    activeWarehouse,
    locations,
    readiness,
    warehouseReadiness,
  } = usePosLocations(orgId, warehouseId)
  const [locationId, setLocationId] = useState("")
  const effectiveLocation =
    locationId && locations.some((l) => l.value === locationId)
      ? locationId
      : (locations[0]?.value ?? "")

  const { memberId } = useModePreferenceMember()
  const storage = useMemo<CartStorage | null>(() => {
    try {
      return typeof window === "undefined" ? null : window.localStorage
    } catch {
      return null
    }
  }, [])
  const [cart, setCart] = useState<CartLine[]>([])
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null)
  const [parkOpen, setParkOpen] = useState(false)
  const leaveResolver = useRef<((ok: boolean) => void) | null>(null)
  const [method, setMethod] = useState<"CASH" | "CARD">("CASH")
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(false)
  const [terminal, setTerminal] = useState(false)
  // The permission a refused step said the role is missing (#1888): the one part an admin can fix.
  const [missingPermission, setMissingPermission] = useState<string | null>(
    null
  )
  // A charge whose outcome is unknown: the sale may exist, so the key is frozen until it is resumed.
  const [unresolved, setUnresolved] = useState(false)
  const [doneSaleId, setDoneSaleId] = useState<string | null>(null)
  const keyRef = useRef(newKey())
  const mutation = useCreatePosSaleMutation(orgId)
  const advance = useAdvancePosSaleMutation(orgId)
  const [step, setStep] = useState<SaleStep | null>(null)

  const picker = useForm<{ customerId: string }>({
    defaultValues: { customerId: "" },
  })
  const customerId = useWatch({ control: picker.control, name: "customerId" })
  const [focusSignal, setFocusSignal] = useState(0)
  const [flashKey, setFlashKey] = useState<string | null>(null)
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  )

  const add = useCallback(
    (item: SaleOption, unit: SaleUnit) => {
      // A changed cart cannot reuse the key of a sale that may exist (the server hashes the body), so the
      // cart stays as it is until the sale is resolved (#1613).
      if (unresolved) {
        toast.error(t("ui.cartLocked"))
        return
      }
      const price = unitSellingPrice(item.sellingPrice, unit, digits)
      const lineKey = newKey()
      const existing = cart.find(
        (l) => l.itemId === item.id && l.unitId === unit.unitId
      )
      setCart((prev) =>
        addToCart(prev, {
          key: lineKey,
          itemId: item.id,
          name: item.name,
          unitId: unit.unitId,
          unitLabel: unit.symbol,
          qty: "1",
          price: price ?? "",
          discount: "0",
        })
      )
      setFlashKey(existing?.key ?? lineKey)
      clearTimeout(flashTimer.current)
      flashTimer.current = setTimeout(() => setFlashKey(null), 900)
      toast.success(t("ui.added", { name: item.name }))
      // A different cart is a different sale: the old key must not be reused for changed contents.
      keyRef.current = newKey()
      setRetry(false)
      setTerminal(false)
      setFocusSignal((n) => n + 1)
    },
    [cart, digits, t, unresolved]
  )

  useEffect(() => () => clearTimeout(flashTimer.current), [])

  /**
   * Restore a preserved cart once per mount, keyed by member + organization, and only then
   * check it still fits this context. The two halves are deliberately separate: the restore can
   * happen before the location list has loaded, and the check must not run against an empty
   * list and throw away a good cart (#624 criterion 4).
   */
  const restoredRef = useRef(false)
  const savedRef = useRef<StoredCart | null>(null)
  const [checkRestored, setCheckRestored] = useState(false)
  /**
   * False until the saved cart has been read and decided on. The write effect is gated on it:
   * writing before the read resolves means writing the initial empty cart, and `writeCart`
   * clears the key for an empty cart, which destroys the parked cart the read was about to
   * restore. That is not a race in theory - on mount the write effect runs with cart = []
   * before any restore has happened.
   */
  const [restoreResolved, setRestoreResolved] = useState(false)
  useEffect(() => {
    if (restoredRef.current || !memberId || !storage) return
    restoredRef.current = true
    // One read of this device's storage on mount; the decision about what to do with it waits
    // for the location list, because a cart is only restored into a location that still exists.
    savedRef.current = readCart(storage, memberId, orgId, digits)
    if (!savedRef.current) {
      // Nothing parked: the write effect may run from the first render.
      setRestoreResolved(true)
      return
    }
    // The saved cart was parked in one stock location, and the location list on screen belongs to the
    // warehouse currently selected - on a fresh load the organization's first one, which need not be the
    // warehouse the cart came from. Select the saved warehouse first, so the list the check reads is the
    // list the cart would actually be charged from. Without this the check compares a good cart against
    // another warehouse's bins and drops it (#624 criterion 4).
    const target = restoreTargetWarehouse(savedRef.current)
    if (target) setWarehouseId(target)
    setCheckRestored(true)
  }, [memberId, storage, orgId, digits])

  useEffect(() => {
    if (!checkRestored) return
    // The cart's own warehouse decides what the list in hand is worth: another warehouse's answer is
    // "not yet", and a warehouse the organization no longer has is a decision, not patience (#1912).
    const gate = restoreWarehouseGate(
      savedRef.current,
      activeWarehouse,
      warehouses.map((w) => w.value),
      warehouseReadiness
    )
    if (gate === "wait") return
    if (gate === "drop") {
      setCheckRestored(false)
      setRestoreResolved(true)
      savedRef.current = null
      if (storage && memberId) clearSavedCart(storage, memberId, orgId)
      setRestoreNotice(t("ui.cartRestoreDropped"))
      return
    }
    // One decision, made when the location list is trustworthy. Nothing here is derivable from
    // render state: the read happens before the list exists, and the answer decides whether the
    // saved cart survives at all. A pending or failed list is not an answer - it waits, touching
    // neither the cart nor the saved copy, because treating it as empty would drop a good cart.
    const outcome = restoreOutcome(
      savedRef.current,
      locations.map((l) => l.value),
      readiness
    )
    if (outcome.action === "wait") return
    setCheckRestored(false)
    setRestoreResolved(true)
    savedRef.current = null
    if (outcome.action === "none") return
    if (outcome.action === "drop") {
      // The context that would post this sale is gone: say so rather than restore the cart into
      // whatever location happens to be first, and rather than discarding it without a word.
      if (storage && memberId) clearSavedCart(storage, memberId, orgId)
      setRestoreNotice(t("ui.cartRestoreDropped"))
      return
    }
    setCart(outcome.cart)
    if (outcome.warehouseId) setWarehouseId(outcome.warehouseId)
    setLocationId(outcome.locationId)
    setRestoreNotice(
      outcome.dropped > 0
        ? t("ui.cartRestoredPartial", { count: outcome.dropped })
        : t("ui.cartRestored")
    )
  }, [
    checkRestored,
    activeWarehouse,
    warehouses,
    warehouseReadiness,
    locations,
    readiness,
    storage,
    memberId,
    orgId,
    t,
  ])

  // Keep the device copy in step with the cart, but never before the restore has resolved: an
  // early write carries the initial empty cart, and writeCart clears the key for an empty cart,
  // which would delete the parked cart this screen is about to restore.
  useEffect(() => {
    if (!storage || !memberId || !restoreResolved) return
    writeCart(
      storage,
      memberId,
      orgId,
      cart,
      activeWarehouse,
      effectiveLocation
    )
  }, [
    storage,
    memberId,
    orgId,
    cart,
    activeWarehouse,
    effectiveLocation,
    restoreResolved,
  ])

  /**
   * Criterion 3: a non-empty cart is never left silently. The shell asks this guard before a
   * mode switch, an organization switch or sidebar navigation, and the guard answers with the
   * cashier's choice. An empty cart answers immediately and shows nothing.
   */
  const guard = useCallback(() => {
    if (cart.length === 0) return true
    return new Promise<boolean>((resolve) => {
      leaveResolver.current = resolve
      setParkOpen(true)
    })
  }, [cart.length])
  useLeaveGuard(guard)

  const choosePark = (choice: ParkChoice) => {
    const resolve = leaveResolver.current
    leaveResolver.current = null
    setParkOpen(false)
    if (choice === "discard") {
      setCart([])
      if (storage && memberId) clearSavedCart(storage, memberId, orgId)
    }
    resolve?.(choice !== "stay")
  }

  const patch = (key: string, p: Partial<CartLine>) => {
    if (unresolved) return
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, ...p } : l)))
    keyRef.current = newKey()
    setRetry(false)
    setTerminal(false)
  }
  const remove = (key: string) => {
    if (unresolved) return
    setCart((prev) => prev.filter((l) => l.key !== key))
    keyRef.current = newKey()
    setRetry(false)
    setTerminal(false)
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
      let res = await mutation.mutateAsync({ orgId, data: body })
      let sale = (res as { data?: SaleProgress }).data
      // One posting lifecycle per request: keep going until the sale reports a finished state.
      while (sale && sale.status === "PROCESSING") {
        setStep(nextStep(sale))
        res = await advance.mutateAsync({ orgId, posSaleId: sale.id })
        sale = (res as { data?: SaleProgress }).data
      }
      setStep(null)
      setUnresolved(false)
      setMissingPermission(null)
      setDoneSaleId(sale?.id ?? null)
      // The sale is posted; a reload must not bring its cart back as if it were still pending.
      if (storage && memberId) clearSavedCart(storage, memberId, orgId)
    } catch (e) {
      setStep(null)
      // An unknown outcome keeps the key and says so: the next press resumes the same sale and adopts the
      // documents it already posted, instead of telling the cashier the sale did not happen (#1613).
      const failure = afterChargeFailure(keyRef.current, e, newKey)
      keyRef.current = failure.key
      setUnresolved(failure.unresolved)
      setRetry(failure.retry)
      setTerminal(failure.terminal)
      // A compensated step refused for a missing permission names it in the wrapper's message (#1855);
      // show which one, or the cashier is told to read a reason that is not on the screen (#1888).
      setMissingPermission(
        failure.outcome === "UNKNOWN"
          ? null
          : (posSaleMissingPermission(e) ?? null)
      )
      // The routes put the failing step's code in `message` (#1646): log it for
      // support, show the cashier the written message in their language.
      console.error("pos sale failed", parseApiError(e))
      setError(
        failure.outcome === "UNKNOWN"
          ? t("ui.outcomeUnknown")
          : posSaleErrorMessage(
              e,
              (code) =>
                i18n.exists(`pos-sale:errors.${code}`)
                  ? t(`errors.${code}` as never)
                  : undefined,
              t("errors.POS_SALE_STEP_FAILED")
            )
      )
    }
  }

  const startNew = () => {
    setStep(null)
    setDoneSaleId(null)
    setCart([])
    setError(null)
    setRetry(false)
    setTerminal(false)
    setMissingPermission(null)
    setUnresolved(false)
    keyRef.current = newKey()
    picker.reset({ customerId: "" })
    setFocusSignal((x) => x + 1)
  }

  const pending = mutation.isPending || advance.isPending
  const saleAbilities = usePosSaleAbilities(orgId)
  const gate = chargeGate({
    canCreateSale: saleAbilities.canCreateSale,
    permissionsLoading: saleAbilities.loading,
    lineCount: cart.length,
    everyLinePriced: cart.every((l) => l.price !== ""),
    totalsValid: totals.valid,
    hasLocation: Boolean(effectiveLocation),
    pending,
  })
  const canCharge = gate.canCharge

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
        {onOpenHistory ? (
          <Button variant="outline" onClick={onOpenHistory}>
            {t("ui.historyAction")}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <OmniField
            orgId={orgId}
            warehouseId={activeWarehouse || undefined}
            locationId={effectiveLocation || undefined}
            locationLabel={
              locations.find((l) => l.value === effectiveLocation)?.label
            }
            disabled={pending || unresolved}
            onPick={add}
            focusSignal={focusSignal}
          />

          <div className="flex flex-col gap-2" data-testid="pos-cart">
            {cart.length === 0 ? (
              <div className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
                {t("ui.emptyCart")}
              </div>
            ) : (
              cart.map((l) => {
                const f = lineFigures(l, digits)
                return (
                  <div
                    key={l.key}
                    className={`grid grid-cols-12 items-end gap-2 rounded-md border p-3 transition-colors ${flashKey === l.key ? "bg-accent" : ""}`}
                  >
                    <div className="col-span-12 flex items-center justify-between gap-2 sm:col-span-4">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{l.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {l.unitLabel}
                        </div>
                      </div>
                    </div>
                    <label className="col-span-4 text-xs sm:col-span-2">
                      {t("ui.qtyColumn")}
                      <Input
                        inputMode="decimal"
                        dir="ltr"
                        value={l.qty}
                        onChange={(e) => patch(l.key, { qty: e.target.value })}
                        disabled={pending || unresolved}
                        aria-label={t("ui.qtyColumn")}
                      />
                    </label>
                    <div className="col-span-4 text-xs sm:col-span-2">
                      {t("ui.priceColumn")}
                      <div
                        dir="ltr"
                        className="mt-1 text-sm font-medium"
                        data-testid="pos-line-price"
                      >
                        {l.price !== "" ? l.price : "-"}
                      </div>
                    </div>
                    <div
                      className="col-span-8 text-end text-sm font-semibold sm:col-span-2"
                      dir="ltr"
                    >
                      {f ? money(f.net) : "-"}
                    </div>
                    <div className="col-span-4 text-end sm:col-span-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => remove(l.key)}
                        disabled={pending || unresolved}
                        aria-label={t("ui.remove")}
                      >
                        {t("ui.remove")}
                      </Button>
                    </div>
                    {l.price === "" ? (
                      <p className="col-span-12 text-xs text-destructive">
                        {t("ui.noPrice")}
                      </p>
                    ) : null}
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
            copy={{
              label: t("ui.customer"),
              placeholder: t("ui.customerPlaceholder"),
            }}
            comboboxCopy={comboboxCopy}
            source={customerSource}
            disabled={pending || unresolved}
          />

          {warehouses.length > 1 || locations.length > 1 ? (
            <div className="grid grid-cols-1 gap-2">
              {warehouses.length > 1 ? (
                <NativeSelect
                  value={activeWarehouse}
                  onChange={(e) => {
                    setWarehouseId(e.target.value)
                    setLocationId("")
                  }}
                  aria-label={t("ui.location")}
                >
                  {warehouses.map((w) => (
                    <NativeSelectOption key={w.value} value={w.value}>
                      {w.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
              {locations.length > 1 ? (
                <NativeSelect
                  value={effectiveLocation}
                  onChange={(e) => setLocationId(e.target.value)}
                  aria-label={t("ui.location")}
                >
                  {locations.map((l) => (
                    <NativeSelectOption key={l.value} value={l.value}>
                      {l.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
            </div>
          ) : null}
          {!effectiveLocation && warehouses.length > 0 ? (
            <p className="text-xs text-destructive">{t("ui.noLocation")}</p>
          ) : null}

          <div>
            <div className="mb-1 text-sm font-medium">{t("ui.payment")}</div>
            <div
              className="grid grid-cols-2 gap-2"
              role="radiogroup"
              aria-label={t("ui.payment")}
            >
              {(["CASH", "CARD"] as const).map((m) => (
                <Button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={method === m}
                  variant={method === m ? "default" : "outline"}
                  onClick={() => setMethod(m)}
                  disabled={pending || unresolved}
                >
                  {m === "CASH" ? t("ui.cash") : t("ui.card")}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between">
              <span>{t("ui.subtotal")}</span>
              <span dir="ltr">{money(totals.subtotal)}</span>
            </div>
            {totals.discount > 0n ? (
              <div className="flex justify-between">
                <span>{t("ui.discount")}</span>
                <span dir="ltr">-{money(totals.discount)}</span>
              </div>
            ) : null}
            <div className="flex justify-between text-lg font-bold">
              <span>{t("ui.total")}</span>
              <span dir="ltr">
                {money(totals.total)} {currency ?? ""}
              </span>
            </div>
          </div>

          <ChargeFailure
            error={error}
            missingPermission={missingPermission}
            terminal={terminal}
            retry={retry}
          />

          {/* #2007: the register says the missing permission up front and keeps the screen usable. The
              action is locked, not hidden, so a cashier sees the sale they could make and the one thing
              standing in the way, instead of building a cart and meeting a 403 at the last step. */}
          {gate.blockedBy === "permission" ? (
            <p
              className="text-sm text-destructive"
              role="status"
              data-testid="pos-no-charge-permission"
            >
              {t("ui.noChargePermission")}
            </p>
          ) : null}

          <Button
            size="lg"
            onClick={submit}
            disabled={!canCharge}
            loading={pending}
          >
            {pending
              ? step === "ORDER"
                ? t("ui.step.order")
                : step === "DELIVERY"
                  ? t("ui.step.delivery")
                  : step === "INVOICE"
                    ? t("ui.step.invoice")
                    : step === "PAYMENT"
                      ? t("ui.step.payment")
                      : t("ui.charging")
              : t("ui.charge", {
                  amount: `${money(totals.total)} ${currency ?? ""}`.trim(),
                })}
          </Button>
        </div>
      </div>

      {restoreNotice ? (
        <div
          className="flex items-start justify-between gap-2 rounded-md border bg-muted px-3 py-2 text-sm"
          data-testid="pos-restore-notice"
        >
          <span>{restoreNotice}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setRestoreNotice(null)}
            aria-label={t("ui.close")}
          >
            {t("ui.close")}
          </Button>
        </div>
      ) : null}

      <ParkDialog open={parkOpen} onChoose={choosePark} />

      <ReceiptDialog
        orgId={orgId}
        saleId={doneSaleId}
        completed
        onClose={startNew}
        onNewSale={startNew}
      />
    </div>
  )
}
