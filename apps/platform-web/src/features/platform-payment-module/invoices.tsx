import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Spinner } from "@workspace/ui/components/spinner"

import {
  getPlatformListInvoicesQueryKey,
  usePlatformListInvoices,
  usePlatformVoidInvoice,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

const STATUSES = ["draft", "open", "paid", "void", "uncollectible"] as const

interface Inv {
  id: string
  orgName: string
  orgCode: string
  number: string | null
  status: (typeof STATUSES)[number]
  currency: string
  totalMinor: number
  amountPaidMinor: number
  issuedAt: string | null
  createdAt: string
}

const money = (minor: number, currency: string) =>
  `${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} ${currency}`

function InvoiceRow({ inv }: { inv: Inv }) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const queryClient = useQueryClient()
  const voidInvoice = usePlatformVoidInvoice()
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canVoid =
    inv.status === "open" &&
    inv.amountPaidMinor === 0 &&
    hasPermission("void_invoice:platform-payment")

  const onVoid = async () => {
    setError(null)
    setMessage(null)
    try {
      await voidInvoice.mutateAsync({
        invoiceId: inv.id,
        data: { reason: reason.trim() },
      })
      setReason("")
      setMessage(t("payments.invoices.voided"))
      void queryClient.invalidateQueries({
        queryKey: getPlatformListInvoicesQueryKey(),
      })
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-2 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{inv.orgName}</span>
        <span className="text-muted-foreground">{inv.orgCode}</span>
        <Badge variant={inv.status === "void" ? "outline" : "secondary"}>
          {t(`payments.invoices.status.${inv.status}`)}
        </Badge>
      </div>
      <div className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
        <span>{inv.number ?? t("payments.invoices.draftNumber")}</span>
        <span>{money(inv.totalMinor, inv.currency)}</span>
        {inv.amountPaidMinor > 0 && (
          <span>
            {t("payments.invoices.paid")}:{" "}
            {money(inv.amountPaidMinor, inv.currency)}
          </span>
        )}
        <span>{new Date(inv.createdAt).toLocaleString()}</span>
      </div>
      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {canVoid && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-xs"
            aria-label={t("payments.invoices.reasonLabel")}
            placeholder={t("payments.invoices.reasonLabel")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            disabled={voidInvoice.isPending || reason.trim().length < 3}
            onClick={() => void onVoid()}
          >
            {voidInvoice.isPending
              ? t("payments.invoices.voiding")
              : t("payments.invoices.void")}
          </Button>
        </div>
      )}
    </div>
  )
}

/** Invoices across organizations, with void for open unpaid ones (A5-04). */
export function Invoices() {
  const { t } = useTranslation("platform-admin")
  const [status, setStatus] = useState("open")
  const query = usePlatformListInvoices(
    status ? { status: status as (typeof STATUSES)[number] } : {}
  )
  const items = (query.data?.data.items ?? []) as Inv[]
  return (
    <section className="space-y-3 border-t pt-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">
          {t("payments.invoices.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("payments.invoices.description")}
        </p>
      </div>
      <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
        <NativeSelectOption value="">
          {t("payments.invoices.allStatuses")}
        </NativeSelectOption>
        {STATUSES.map((v) => (
          <NativeSelectOption key={v} value={v}>
            {t(`payments.invoices.status.${v}`)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {query.isPending && <Spinner className="size-4" />}
      {!query.isPending && items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("payments.invoices.none")}
        </p>
      )}
      {items.map((inv) => (
        <InvoiceRow key={inv.id} inv={inv} />
      ))}
    </section>
  )
}
