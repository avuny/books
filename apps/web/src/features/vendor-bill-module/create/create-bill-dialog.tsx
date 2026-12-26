import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@workspace/ui/components/combobox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { currencyDigits } from "../../purchase-order-module/lib/money-input"
import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import { formatQuantity } from "@/lib/format-quantity"
import {
  useCreateBillMutation,
  useOrderReceipts,
  useSupplierOrders,
  useVendorSuppliers,
} from "../vendor-bill-api"
import { buildCreateBill, type CreateBillLineInput } from "./build-create-bill"

type Props = {
  orgId: string
  onClose: () => void
  onCreated: (billId: string) => void
}

const today = () => new Date().toISOString().slice(0, 10)
const EMPTY: CreateBillLineInput = { quantity: "", netAmount: "", taxRate: "" }
const select = "h-9 w-full rounded-md border bg-background px-2 text-sm"

/**
 * A bill typed from the supplier's invoice, not prefilled from one receipt (#1652).
 *
 * The supplier, then their purchase order, then a posted receipt: the API lists receipts per order, so the form
 * asks in that order instead of pretending it can search every receipt. The receipt's accepted quantity and value
 * are shown as guidance and the person enters what the invoice says; the server decides whether any of it is still
 * billable and refuses with its own message if not.
 */
export function CreateBillDialog({ orgId, onClose, onCreated }: Props) {
  const { t, i18n } = useTranslation("vendor-bill")
  const [supplierSearch, setSupplierSearch] = useState("")
  const [partyId, setPartyId] = useState("")
  const [orderId, setOrderId] = useState("")
  const [receiptId, setReceiptId] = useState("")
  const [invoiceNo, setInvoiceNo] = useState("")
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState("")
  const [notes, setNotes] = useState("")
  const [rows, setRows] = useState<Record<string, CreateBillLineInput>>({})
  const [error, setError] = useState<string | null>(null)

  const { suppliers, isLoading: suppliersLoading } = useVendorSuppliers(
    orgId,
    supplierSearch
  )
  const { orders, isLoading: ordersLoading } = useSupplierOrders(
    orgId,
    partyId || null
  )
  const { receipts, isLoading: receiptsLoading } = useOrderReceipts(
    orgId,
    orderId || null
  )
  const create = useCreateBillMutation(orgId)

  const receipt = receipts.find((r) => r.id === receiptId) ?? null
  const digits = currencyDigits(receipt?.currency ?? "USD")

  const setRow = (id: string, patch: Partial<CreateBillLineInput>) =>
    setRows((m) => ({ ...m, [id]: { ...(m[id] ?? EMPTY), ...patch } }))

  const submit = async () => {
    setError(null)
    if (!receipt) return setError(t("ui.create.pickReceipt"))
    const built = buildCreateBill(
      {
        partyId,
        supplierInvoiceNumber: invoiceNo,
        invoiceDate,
        dueDate,
        notes,
      },
      receipt.lines.map((l) => ({
        purchaseReceiptLineId: l.id,
        acceptedQty: l.acceptedQty,
        receiptValue: l.receiptValue,
      })),
      rows,
      digits
    )
    if (!built.ok) {
      return setError(
        built.reason === "date"
          ? t("ui.create.invalidDate")
          : built.reason === "quantity"
            ? t("ui.create.invalidQty")
            : built.reason === "amount"
              ? t("ui.create.invalidAmount")
              : built.reason === "tax"
                ? t("ui.create.invalidTax")
                : t("ui.create.nothingToBill")
      )
    }
    try {
      const res = await create.mutateAsync({ orgId, data: built.data })
      const id = (res as { data?: { id?: string } }).data?.id
      onClose()
      if (id) onCreated(id)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t("ui.create.title")}</DialogTitle>
          <DialogDescription>
            {error ?? t("ui.create.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="bill-supplier"
            >
              {t("ui.create.supplier")}
            </label>
            {/* One control for one choice (#2219). This used to be a search input sitting
                on a supplier select: typing filtered the list server-side and then you chose
                from the select, so the two steps of one decision read as a doubled field.
                The house combobox does both in one widget - the same one the organization
                switcher uses. */}
            <Combobox
              items={suppliers.map((s) => s.id)}
              value={partyId || null}
              onValueChange={(value) => {
                if (!value) return
                setPartyId(value)
                setOrderId("")
                setReceiptId("")
                setRows({})
                const picked = suppliers.find((s) => s.id === value)
                if (picked) setSupplierSearch(picked.displayName)
              }}
              inputValue={supplierSearch}
              onInputValueChange={(value) => setSupplierSearch(value)}
              itemToStringLabel={(id) =>
                suppliers.find((s) => s.id === id)?.displayName ?? id
              }
              disabled={suppliersLoading}
            >
              <ComboboxInput
                id="bill-supplier"
                placeholder={
                  suppliersLoading
                    ? t("ui.create.loading")
                    : t("ui.create.searchSupplier")
                }
                showTrigger
                triggerLabel={t("ui.create.supplier")}
                className="w-full min-w-0"
              />
              <ComboboxContent
                align="start"
                className="w-(--anchor-width) max-w-(--available-width)"
              >
                <ComboboxEmpty>
                  {t("ui.create.noSupplierMatch")}
                </ComboboxEmpty>
                <ComboboxList>
                  <ComboboxCollection>
                    {(id: string) => {
                      const supplier = suppliers.find((s) => s.id === id)
                      if (!supplier) return null
                      return (
                        <ComboboxItem
                          key={supplier.id}
                          value={supplier.id}
                          className="py-2"
                        >
                          <span className="truncate">
                            {supplier.displayName}
                          </span>
                        </ComboboxItem>
                      )
                    }}
                  </ComboboxCollection>
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
          <div className="flex flex-col gap-1">
            <label
              className="text-xs text-muted-foreground"
              htmlFor="bill-order"
            >
              {t("ui.create.order")}
            </label>
            <select
              id="bill-order"
              className={select}
              value={orderId}
              disabled={!partyId}
              onChange={(e) => {
                setOrderId(e.target.value)
                setReceiptId("")
                setRows({})
              }}
              aria-label={t("ui.create.order")}
            >
              <option value="">
                {ordersLoading
                  ? t("ui.create.loading")
                  : t("ui.create.pickOrder")}
              </option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.number}
                </option>
              ))}
            </select>
            <label
              className="text-xs text-muted-foreground"
              htmlFor="bill-receipt"
            >
              {t("ui.create.receipt")}
            </label>
            <select
              id="bill-receipt"
              className={select}
              value={receiptId}
              disabled={!orderId}
              onChange={(e) => {
                setReceiptId(e.target.value)
                setRows({})
              }}
              aria-label={t("ui.create.receipt")}
            >
              <option value="">
                {receiptsLoading
                  ? t("ui.create.loading")
                  : t("ui.create.pickReceipt")}
              </option>
              {receipts.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.number}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Input
            value={invoiceNo}
            onChange={(e) => setInvoiceNo(e.target.value)}
            placeholder={t("ui.create.invoiceNumber")}
            aria-label={t("ui.create.invoiceNumber")}
          />
          <Input
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            aria-label={t("ui.create.invoiceDate")}
          />
          <Input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            aria-label={t("ui.create.dueDate")}
          />
        </div>

        {receipt ? (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.create.item"),
                    t("ui.create.accepted"),
                    t("ui.create.receiptValue"),
                    t("ui.create.billedQty"),
                    t("ui.create.netAmount"),
                    t("ui.create.taxRate"),
                  ].map((h) => (
                    <th key={h} className="px-3 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {receipt.lines.map((line) => {
                  const row = rows[line.id] ?? EMPTY
                  return (
                    <tr key={line.id} className="border-t">
                      <td className="px-3 py-2">{line.itemName ?? line.id}</td>
                      <td className="px-3 py-2">
                        {formatQuantity(line.acceptedQty)}{" "}
                        {line.unitSymbol ?? ""}
                      </td>
                      <td className="px-3 py-2">
                        {formatMinorAmount(
                          line.receiptValue,
                          receipt.currency,
                          i18n.language
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.quantity}
                          inputMode="decimal"
                          onChange={(e) =>
                            setRow(line.id, { quantity: e.target.value })
                          }
                          aria-label={t("ui.create.billedQty")}
                          className="w-28"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.netAmount}
                          inputMode="decimal"
                          onChange={(e) =>
                            setRow(line.id, { netAmount: e.target.value })
                          }
                          aria-label={t("ui.create.netAmount")}
                          className="w-32"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.taxRate}
                          inputMode="decimal"
                          onChange={(e) =>
                            setRow(line.id, { taxRate: e.target.value })
                          }
                          aria-label={t("ui.create.taxRate")}
                          className="w-20"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <Input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t("ui.create.notes")}
          aria-label={t("ui.create.notes")}
        />

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("ui.cancel")}
          </Button>
          <Button
            loading={create.isPending}
            disabled={create.isPending || !receipt}
            onClick={submit}
          >
            {create.isPending ? t("ui.create.creating") : t("ui.create.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
