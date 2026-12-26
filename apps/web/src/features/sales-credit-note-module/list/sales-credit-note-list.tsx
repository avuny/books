import { DocumentMobileCard } from "@/components/document-mobile-card"
import { useState } from "react"
import { Printer } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useGetOrganization } from "@/api"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Textarea } from "@workspace/ui/components/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { formatMinorAmount } from "../../purchase-order-module/lib/format-money"
import {
  useSalesCreditNoteAbilities,
  useSalesCreditNotes,
  useDeleteNoteMutation,
  usePostNoteMutation,
  useReverseNoteMutation,
} from "../sales-credit-note-api"
import { InvoiceCreditNoteDialog } from "../dialog"
import { InvoicePickerDialog } from "../../sales-invoice-module/list/invoice-picker-dialog"
import type { SalesInvoiceDto } from "../../sales-invoice-module/types"
import type { SalesCreditNoteDto } from "../types"
import { CreditNoteDocumentView } from "../document"

type Props = { orgId: string }

export function SalesCreditNoteList({ orgId }: Props) {
  const { t, i18n } = useTranslation("sales-credit-note")
  const abilities = useSalesCreditNoteAbilities(orgId)
  const { notes, isLoading } = useSalesCreditNotes(orgId)
  const org = useGetOrganization(orgId)
  // #1936: the note has no detail screen, so its document opens from the row that already holds it.
  const [printing, setPrinting] = useState<SalesCreditNoteDto | null>(null)
  const postMutation = usePostNoteMutation(orgId)
  const reverseMutation = useReverseNoteMutation(orgId)
  const deleteMutation = useDeleteNoteMutation(orgId)
  const [reversing, setReversing] = useState<SalesCreditNoteDto | null>(null)
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [creatingFor, setCreatingFor] = useState<SalesInvoiceDto | null>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      await fn()
      return true
    } catch (e) {
      setError(parseApiError(e).message || null)
      return false
    }
  }

  const reverse = async () => {
    if (!reversing) return
    if (
      await run(() =>
        reverseMutation.mutateAsync({
          orgId,
          id: reversing.id,
          data: { reason: reason.trim() },
        })
      )
    ) {
      setReversing(null)
      setReason("")
    }
  }

  /**
   * #2173: the same actions on both layouts. At 390px the eight-column table put this
   * cell past the right edge, so the actions that make a credit note useful - print it,
   * post it, reverse it - were only reachable by a sideways scroll nobody was told
   * about. One block of buttons, rendered in the table cell and on the card.
   */
  // #2180: the action row wraps where it is on a phone card and holds its line in the table.
  // One breakpoint on the one container, not a second mode: below `md` the card has the width
  // and may wrap; from `md` up the same buttons sit in a table cell that can no longer borrow
  // width from the cells now holding their lines, and stacking them there read as a mistake.
  const rowActions = (p: SalesCreditNoteDto) => (
    <div className="flex flex-wrap gap-2 md:flex-nowrap">
      <Button size="sm" variant="outline" onClick={() => setPrinting(p)}>
        <Printer className="size-4" />
        {t("ui.print.action")}
      </Button>
      {p.status === "DRAFT" && abilities.canPostNote ? (
        <Button
          loading={postMutation.isPending}
          size="sm"
          variant="outline"
          disabled={postMutation.isPending}
          onClick={() =>
            run(() => postMutation.mutateAsync({ orgId, id: p.id }))
          }
        >
          {t("ui.post")}
        </Button>
      ) : null}
      {p.status === "DRAFT" && abilities.canDeleteNote ? (
        <Button
          loading={deleteMutation.isPending}
          size="sm"
          variant="outline"
          disabled={deleteMutation.isPending}
          onClick={() =>
            run(() => deleteMutation.mutateAsync({ orgId, id: p.id }))
          }
        >
          {t("ui.delete")}
        </Button>
      ) : null}
      {p.status === "POSTED" && abilities.canReverseNote ? (
        <Button size="sm" variant="outline" onClick={() => setReversing(p)}>
          {t("ui.reverse")}
        </Button>
      ) : null}
    </div>
  )

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{t("ui.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("ui.description")}</p>
        </div>
        {abilities.canCreateNote && abilities.canPostNote ? (
          <Button onClick={() => setPicking(true)}>
            {t("ui.dialog.open")}
          </Button>
        ) : null}
      </div>
      {error && !reversing ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.number"),
                    t("ui.customer"),
                    t("ui.date"),
                    t("ui.invoice"),
                    t("ui.reason"),
                    t("ui.amount"),
                    t("ui.status"),
                    "",
                  ].map((h, i) => (
                    <th key={i} className="px-3 py-2 text-start font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {notes.length === 0 ? (
                  <tr className="border-t">
                    <td
                      colSpan={8}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      {t("ui.none")}
                    </td>
                  </tr>
                ) : null}
                {notes.map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="px-3 py-2 font-medium whitespace-nowrap">
                      {p.number}
                    </td>
                    <td className="px-3 py-2">{p.customerName ?? ""}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {p.creditDate}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {p.salesInvoiceNumber ?? p.salesInvoiceId}
                    </td>
                    <td className="px-3 py-2">{p.reason}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatMinorAmount(p.total, p.currency, i18n.language)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {t(`labels.status.${p.status}`)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {rowActions(p)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* #2173: at 390px a card per note, carrying every column and the same actions. */}
          <div className="flex flex-col divide-y rounded-md border md:hidden">
            {notes.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                {t("ui.none")}
              </p>
            ) : (
              notes.map((p) => (
                <DocumentMobileCard
                  key={p.id}
                  title={p.number}
                  subtitle={p.customerName ?? ""}
                  badge={
                    <span className="text-xs text-muted-foreground">
                      {t(`labels.status.${p.status}`)}
                    </span>
                  }
                  fields={[
                    { label: t("ui.date"), value: p.creditDate },
                    {
                      label: t("ui.invoice"),
                      value: p.salesInvoiceNumber ?? p.salesInvoiceId,
                    },
                    { label: t("ui.reason"), value: p.reason, wide: true },
                    {
                      label: t("ui.amount"),
                      value: formatMinorAmount(
                        p.total,
                        p.currency,
                        i18n.language
                      ),
                      wide: true,
                    },
                  ]}
                  actions={rowActions(p)}
                />
              ))
            )}
          </div>
        </>
      )}
      {picking ? (
        <InvoicePickerDialog
          orgId={orgId}
          title={t("ui.pick.title")}
          description={t("ui.pick.description")}
          noneLabel={t("ui.pick.none")}
          cancelLabel={t("ui.cancel")}
          onClose={() => setPicking(false)}
          onPick={(invoice) => {
            setPicking(false)
            setCreatingFor(invoice)
          }}
        />
      ) : null}
      {creatingFor ? (
        <InvoiceCreditNoteDialog
          orgId={orgId}
          invoice={creatingFor}
          onClose={() => setCreatingFor(null)}
        />
      ) : null}
      <Dialog
        open={Boolean(printing)}
        onOpenChange={(o) => !o && setPrinting(null)}
      >
        {/* The print overrides are the document's, not the dialog's: `DialogContent` is a fixed,
              translated, height-capped box, so a document positioned at the page origin in print would
              resolve against it and print clipped and offset. Static and untranslated in print, the
              document resolves against the page. On screen nothing changes. */}
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl print:static print:max-h-none print:translate-none print:transform-none print:overflow-visible">
          <DialogHeader>
            <DialogTitle>{t("ui.print.title")}</DialogTitle>
            <DialogDescription>{t("ui.print.description")}</DialogDescription>
          </DialogHeader>
          {printing ? (
            <CreditNoteDocumentView
              note={printing}
              organizationName={org.data?.data?.name}
            />
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrinting(null)}>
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
        open={Boolean(reversing)}
        onOpenChange={(o) => !o && setReversing(null)}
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
            <Button variant="outline" onClick={() => setReversing(null)}>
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
    </div>
  )
}
