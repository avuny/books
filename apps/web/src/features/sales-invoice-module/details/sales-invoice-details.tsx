import { useState } from "react"
import { ArrowLeft, Printer, Receipt } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useGetOrganization } from "@/api"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Textarea } from "@workspace/ui/components/textarea"
import { ConfirmDialog } from "@workspace/ui/blocks/data-table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { documentTaxStatus } from "@avuny/contracts"
import { EditInvoiceDialog } from "../edit"
import { InvoiceCreditNoteDialog } from "../../sales-credit-note-module/dialog"
import { useSalesCreditNoteAbilities } from "../../sales-credit-note-module/sales-credit-note-api"
import { InvoicePaymentDialog } from "../../customer-payment-module/dialog"
import {
  useCustomerPaymentAbilities,
  useCustomerPayments,
} from "../../customer-payment-module/customer-payment-api"
import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  useDeleteInvoiceMutation,
  usePostInvoiceMutation,
  useReverseInvoiceMutation,
  useSalesInvoice,
  useSalesInvoiceAbilities,
} from "../sales-invoice-api"
import { formatQuantity } from "@/lib/format-quantity"

import { AttachmentsPanel } from "../../attachment-module"
import { TaxStatusNote, taxFigure } from "@/features/lib/tax-status"
import { InvoiceDocumentView } from "./invoice-document-view"
import { SalesReceiptDocumentView } from "../receipt"

type Props = { orgId: string; invoiceId: string; onBack: () => void }

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{value || "-"}</dd>
    </div>
  )
}

export function SalesInvoiceDetails({ orgId, invoiceId, onBack }: Props) {
  const { t, i18n } = useTranslation("sales-invoice")
  const { t: tp } = useTranslation("customer-payment")
  const { t: tc } = useTranslation("sales-credit-note")
  const { invoice, isLoading } = useSalesInvoice(orgId, invoiceId)
  const abilities = useSalesInvoiceAbilities(orgId)
  const postMutation = usePostInvoiceMutation(orgId)
  const reverseMutation = useReverseInvoiceMutation(orgId)
  const deleteMutation = useDeleteInvoiceMutation(orgId)
  const paymentAbilities = useCustomerPaymentAbilities(orgId)
  const noteAbilities = useSalesCreditNoteAbilities(orgId)
  const org = useGetOrganization(orgId)
  const { payments } = useCustomerPayments(orgId)
  const [dialog, setDialog] = useState<
    | "edit"
    | "post"
    | "reverse"
    | "delete"
    | "pay"
    | "credit"
    | "print"
    | "receipt"
    | null
  >(null)
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)

  if (isLoading)
    return <div className="p-6 text-sm text-muted-foreground">…</div>
  if (!invoice)
    return (
      <div className="p-6 text-sm text-muted-foreground">
        {t("ui.notFound")}
      </div>
    )

  // #1936: a posted payment that was applied to this invoice is a receipt the customer can ask for
  // again. The list is the payment's own allocation, so a payment split across invoices shows up on
  // each one and prints only the part that belongs here.
  const receipts = payments.filter(
    (payment) =>
      payment.status === "POSTED" &&
      payment.allocations.some(
        (allocation) => allocation.salesInvoiceId === invoice.id
      )
  )
  const receiptPayment =
    receipts.find((payment) => payment.id === receiptPaymentId) ??
    receipts[0] ??
    null
  const money = (v: string) =>
    formatMinorAmount(v, invoice.currency, i18n.language)
  // #1041: the document says the same thing its lines do, so an invoice never shows a silent tax zero.
  const taxStatus = documentTaxStatus(invoice.lines)
  const fail = (e: unknown) => setError(parseApiError(e).message || null)

  const post = async () => {
    setError(null)
    try {
      await postMutation.mutateAsync({ orgId, id: invoice.id })
      setDialog(null)
    } catch (e) {
      fail(e)
    }
  }
  const reverse = async () => {
    setError(null)
    try {
      await reverseMutation.mutateAsync({
        orgId,
        id: invoice.id,
        data: { reason: reason.trim() },
      })
      setDialog(null)
      setReason("")
    } catch (e) {
      fail(e)
    }
  }
  const remove = async () => {
    try {
      await deleteMutation.mutateAsync({ orgId, id: invoice.id })
      onBack()
    } catch (e) {
      fail(e)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {t("ui.back")}
          </Button>
          {/* #2145: a draft has no number until it is issued, so the heading says what it is instead of showing
              a number that does not exist yet - or, worse, one that could still change. */}
          <h1 className="text-xl font-semibold">{invoice.number ?? t(`labels.status.${invoice.status}`)}</h1>
          <span className="rounded-md border px-2 py-0.5 text-xs">
            {t(`labels.status.${invoice.status}`)}
          </span>
          {invoice.paymentStatus ? (
            <span className="rounded-md border px-2 py-0.5 text-xs">
              {t(`labels.paymentStatus.${invoice.paymentStatus}`)}
            </span>
          ) : null}
        </div>
        <div className="flex gap-2">
          {/* #1617: the document is printable at any status, because a draft invoice is still a document
              someone has to check before it is posted. */}
          <Button variant="outline" onClick={() => setDialog("print")}>
            <Printer className="size-4" />
            {t("ui.print.action")}
          </Button>
          {receiptPayment ? (
            <Button
              variant="outline"
              onClick={() => {
                setReceiptPaymentId(receiptPayment.id)
                setDialog("receipt")
              }}
            >
              <Receipt className="size-4" />
              {t("ui.receiptDocument.action")}
            </Button>
          ) : null}
          {invoice.status === "DRAFT" && abilities.canUpdateInvoice ? (
            <Button variant="outline" onClick={() => setDialog("edit")}>
              {t("ui.edit.open")}
            </Button>
          ) : null}
          {invoice.status === "DRAFT" && abilities.canPostInvoice ? (
            <Button onClick={() => setDialog("post")}>{t("ui.post")}</Button>
          ) : null}
          {invoice.status === "DRAFT" && abilities.canDeleteInvoice ? (
            <Button variant="outline" onClick={() => setDialog("delete")}>
              {t("ui.delete")}
            </Button>
          ) : null}
          {invoice.status === "POSTED" &&
          paymentAbilities.canCreatePayment &&
          paymentAbilities.canPostPayment &&
          BigInt(invoice.outstandingAmount) > 0n ? (
            <Button onClick={() => setDialog("pay")}>
              {tp("ui.dialog.open")}
            </Button>
          ) : null}
          {invoice.status === "POSTED" &&
          noteAbilities.canCreateNote &&
          noteAbilities.canPostNote &&
          BigInt(invoice.outstandingAmount) > 0n ? (
            <Button variant="outline" onClick={() => setDialog("credit")}>
              {tc("ui.dialog.open")}
            </Button>
          ) : null}
          {/* #1554 ruling (b): a fully paid invoice cannot be credited (the credit
              cannot exceed what is still owed, and there is no refund/customer-credit
              document yet, #968) — say so instead of the action disappearing. */}
          {invoice.status === "POSTED" &&
          noteAbilities.canCreateNote &&
          noteAbilities.canPostNote &&
          BigInt(invoice.outstandingAmount) === 0n ? (
            <Button
              variant="outline"
              disabled
              title={tc("ui.dialog.paidReason")}
            >
              {tc("ui.dialog.open")}
            </Button>
          ) : null}
          {invoice.status === "POSTED" && abilities.canReverseInvoice ? (
            <Button variant="outline" onClick={() => setDialog("reverse")}>
              {t("ui.reverse")}
            </Button>
          ) : null}
        </div>
      </div>
      {error && !dialog ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      {invoice.status === "POSTED" &&
      noteAbilities.canCreateNote &&
      noteAbilities.canPostNote &&
      BigInt(invoice.outstandingAmount) === 0n ? (
        <p className="text-sm text-muted-foreground">
          {tc("ui.dialog.paidReason")}
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label={t("ui.customer")} value={invoice.customerName} />
        <Field label={t("ui.order")} value={invoice.salesOrderNumber} />
        <Field label={t("ui.invoiceDate")} value={invoice.invoiceDate} />
        <Field label={t("ui.dueDate")} value={invoice.dueDate} />
        <Field label={t("ui.paymentTerm")} value={invoice.paymentTermName} />
        <Field label={t("ui.subtotal")} value={money(invoice.subtotal)} />
        <Field label={t("ui.discount")} value={money(invoice.discountAmount)} />
        <Field
          label={t("ui.tax")}
          value={
            <span className="flex flex-col gap-0.5">
              <span>{taxFigure(taxStatus, invoice.taxAmount, money)}</span>
              <TaxStatusNote
                status={taxStatus}
                copy={{
                  notConfigured: t("ui.taxNotConfigured"),
                  unknown: t("ui.taxStatusUnknown"),
                }}
              />
            </span>
          }
        />
        <Field label={t("ui.total")} value={money(invoice.total)} />
        {BigInt(invoice.withheldAmount) > 0n ? (
          <>
            <Field
              label={t("ui.withheld")}
              value={money(invoice.withheldAmount)}
            />
            <Field label={t("ui.netDue")} value={money(invoice.netDue)} />
          </>
        ) : null}
        {invoice.taxDate && invoice.taxDate !== invoice.invoiceDate ? (
          <Field label={t("ui.taxDate")} value={invoice.taxDate} />
        ) : null}
        <Field label={t("ui.paid")} value={money(invoice.paidAmount)} />
        {/* #1616: outstanding already subtracts posted credit notes, so the
            credited amount must be on the screen or the figures cannot be
            reconciled (total 50, paid 0, outstanding 40, credit unseen). */}
        {BigInt(invoice.creditedAmount) > 0n ? (
          <Field
            label={t("ui.credited")}
            value={money(invoice.creditedAmount)}
          />
        ) : null}
        <Field
          label={t("ui.outstanding")}
          value={money(invoice.outstandingAmount)}
        />
        <Field label={t("ui.notes")} value={invoice.notes} />
      </dl>
      {invoice.reverseReason ? (
        <p className="text-sm text-muted-foreground">
          {t("ui.reversedWhy", { reason: invoice.reverseReason })}
        </p>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{t("ui.lines")}</h2>
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {[
                  t("ui.item"),
                  t("ui.delivery"),
                  t("ui.qty"),
                  t("ui.unitPrice"),
                  t("ui.net"),
                  t("ui.tax"),
                  t("ui.lineTotal"),
                ].map((h) => (
                  <th key={h} className="px-3 py-2 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((l) => (
                <tr key={l.id} className="border-t">
                  <td className="px-3 py-2">{l.itemName ?? l.itemId}</td>
                  <td className="px-3 py-2">{l.salesDeliveryNumber ?? ""}</td>
                  <td className="px-3 py-2">
                    {formatQuantity(l.quantity)} {l.unitSymbol ?? ""}
                  </td>
                  <td className="px-3 py-2">{money(l.unitPrice)}</td>
                  <td className="px-3 py-2">{money(l.netAmount)}</td>
                  <td className="px-3 py-2">
                    {taxFigure(l.documentTaxStatus, l.taxAmount, money)}
                  </td>
                  <td className="px-3 py-2">{money(l.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AttachmentsPanel
        orgId={orgId}
        targetType="sales_invoice"
        targetId={invoice.id}
      />

      <Dialog
        open={dialog === "print"}
        onOpenChange={(o) => !o && setDialog(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("ui.print.title")}</DialogTitle>
            <DialogDescription>{t("ui.print.description")}</DialogDescription>
          </DialogHeader>
          <InvoiceDocumentView
            invoice={invoice}
            organizationName={org.data?.data?.name}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {t("ui.cancel")}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              {t("ui.print.action")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "receipt"}
        onOpenChange={(o) => !o && setDialog(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{t("ui.receiptDocument.title")}</DialogTitle>
            <DialogDescription className="sr-only">
              {t("ui.receiptDocument.description")}
            </DialogDescription>
          </DialogHeader>
          {receipts.length > 1 ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs text-muted-foreground">
                {t("ui.receiptDocument.choose")}
              </span>
              <select
                className="h-9 rounded-md border bg-background px-2 text-sm"
                value={receiptPayment?.id ?? ""}
                onChange={(e) => setReceiptPaymentId(e.target.value)}
              >
                {receipts.map((payment) => (
                  <option key={payment.id} value={payment.id}>
                    {payment.number}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {receiptPayment ? (
            <SalesReceiptDocumentView
              invoice={invoice}
              payment={receiptPayment}
              organizationName={org.data?.data?.name}
            />
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {t("ui.cancel")}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              {t("ui.print.action")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {dialog === "edit" ? (
        <EditInvoiceDialog
          orgId={orgId}
          invoice={invoice}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "credit" ? (
        <InvoiceCreditNoteDialog
          orgId={orgId}
          invoice={invoice}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === "pay" ? (
        <InvoicePaymentDialog
          orgId={orgId}
          invoice={invoice}
          onClose={() => setDialog(null)}
        />
      ) : null}

      <ConfirmDialog
        open={dialog === "post"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("ui.postTitle")}
        description={error ?? t("ui.postDescription")}
        confirmLabel={t("ui.post")}
        cancelLabel={t("ui.cancel")}
        onConfirm={post}
      />

      <Dialog
        open={dialog === "reverse"}
        onOpenChange={(o) => !o && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ui.reverseTitle")}</DialogTitle>
            <DialogDescription>
              {error ?? t("ui.reverseDescription")}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("ui.reason")}
            aria-label={t("ui.reason")}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {t("ui.cancel")}
            </Button>
            <Button
              loading={reverseMutation.isPending}
              onClick={reverse}
              disabled={reverseMutation.isPending || !reason.trim()}
            >
              {t("ui.reverse")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t("ui.deleteTitle")}
        description={t("ui.deleteDescription")}
        confirmLabel={t("ui.delete")}
        cancelLabel={t("ui.cancel")}
        onConfirm={remove}
      />
    </div>
  )
}
