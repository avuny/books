import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

import { platformExportBilling, usePlatformBillingMetrics } from "@/api"

interface Total {
  currency: string
  count: number
  totalMinor: number
}

const money = (minor: number, currency: string) =>
  `${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} ${currency}`

function Totals({ label, rows }: { label: string; rows: Total[] }) {
  const { t } = useTranslation("platform-admin")
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      {rows.length === 0 ? (
        <div className="text-sm">{t("payments.overview.none")}</div>
      ) : (
        rows.map((r) => (
          <div key={r.currency} className="text-sm font-medium">
            {money(r.totalMinor, r.currency)}{" "}
            <span className="font-normal text-muted-foreground">
              ({r.count})
            </span>
          </div>
        ))
      )}
    </div>
  )
}

/** Money and subscription counts plus CSV export (A5-05). */
export function BillingOverview() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformBillingMetrics()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const m = query.data?.data

  const download = async (kind: "payments" | "invoices") => {
    setError(null)
    setBusy(kind)
    try {
      const res = await platformExportBilling({ kind })
      const file = res.data
      const url = URL.createObjectURL(
        new Blob([file.content], { type: file.contentType })
      )
      const a = document.createElement("a")
      a.href = url
      a.download = file.fileName
      a.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">
          {t("payments.overview.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("payments.overview.description")}
        </p>
      </div>
      {query.isPending && <Spinner className="size-4" />}
      {m && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">
              {t("payments.overview.pending")}
            </div>
            <div className="text-lg font-semibold">{m.pendingPayments}</div>
          </div>
          <Totals
            label={t("payments.overview.openInvoices")}
            rows={m.openInvoices}
          />
          <Totals label={t("payments.overview.paid")} rows={m.paidLast30Days} />
          <Totals
            label={t("payments.overview.refunded")}
            rows={m.refundedLast30Days}
          />
        </div>
      )}
      {m && (
        <p className="text-sm text-muted-foreground">
          {t("payments.overview.subscriptions")}:{" "}
          {Object.entries(m.subscriptionsByStatus)
            .map(([k, v]) => `${k} ${v}`)
            .join(", ") || t("payments.overview.none")}
        </p>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        {(["payments", "invoices"] as const).map((k) => (
          <Button
            key={k}
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void download(k)}
          >
            {busy === k
              ? t("payments.overview.exporting")
              : t(
                  k === "payments"
                    ? "payments.overview.exportPayments"
                    : "payments.overview.exportInvoices"
                )}
          </Button>
        ))}
      </div>
    </section>
  )
}
