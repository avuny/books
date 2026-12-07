import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Spinner } from "@workspace/ui/components/spinner"

import { usePlatformDashboard } from "@/api"

const money = (minor: number, currency: string) =>
  `${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} ${currency}`

function Stat({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  )
}

/** Dashboard metrics (A7-01, PLATFORM-ADMIN-SPEC 5.1). Read only. */
export function Dashboard() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformDashboard()
  const d = query.data?.data

  if (query.isLoading)
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {t("dashboard.title")}
      </div>
    )
  if (query.isError || !d)
    return (
      <Alert variant="destructive">
        <AlertDescription>{t("dashboard.error")}</AlertDescription>
      </Alert>
    )

  const conversion =
    d.trials.endedLast30Days === 0
      ? null
      : Math.round(
          (d.trials.convertedLast30Days / d.trials.endedLast30Days) * 100
        )

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("dashboard.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("dashboard.description")}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("dashboard.mrr")}>
          {d.mrr.length === 0
            ? t("dashboard.none")
            : d.mrr.map((r) => (
                <div key={r.currency} className="font-medium">
                  {money(r.amountMinor, r.currency)}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({r.subscriptions})
                  </span>
                </div>
              ))}
        </Stat>

        <Stat label={t("dashboard.activeSubscriptions")}>
          {d.activeSubscriptions.length === 0
            ? t("dashboard.none")
            : d.activeSubscriptions.map((p) => (
                <div key={p.planCode} className="flex justify-between gap-2">
                  <span>{p.planName}</span>
                  <span className="font-medium">{p.count}</span>
                </div>
              ))}
        </Stat>

        <Stat label={t("dashboard.trials")}>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.trialsRunning")}</span>
            <span className="font-medium">{d.trials.running}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.trialsEnded")}</span>
            <span className="font-medium">{d.trials.endedLast30Days}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.trialsConverted")}</span>
            <span className="font-medium">
              {d.trials.convertedLast30Days}
              {conversion === null ? "" : ` (${conversion}%)`}
            </span>
          </div>
        </Stat>

        <Stat label={t("dashboard.churn")}>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.churnEnded")}</span>
            <span className="font-medium">{d.churn.endedLast30Days}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.churnBase")}</span>
            <span className="font-medium">{d.churn.liveAtWindowStart}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>{t("dashboard.churnRate")}</span>
            <span className="font-medium">
              {d.churn.rate === null
                ? "-"
                : `${Math.round(d.churn.rate * 100)}%`}
            </span>
          </div>
        </Stat>

        <Stat label={t("dashboard.failedPayments")}>
          <div className="font-medium">{d.failedPayments.last7Days}</div>
          {d.failedPayments.byCurrency.map((c) => (
            <div key={c.currency} className="text-muted-foreground">
              {money(c.amountMinor, c.currency)} ({c.count})
            </div>
          ))}
        </Stat>

        <Stat label={t("dashboard.renewals")}>
          <div className="font-medium">{d.renewals.next30Days}</div>
          {d.renewals.nextAt && (
            <div className="text-muted-foreground">
              {t("dashboard.renewalsNext")}{" "}
              {new Date(d.renewals.nextAt).toLocaleDateString()}
            </div>
          )}
        </Stat>

        <Stat label={t("dashboard.jobs")}>
          {d.jobs.failing.length === 0
            ? t("dashboard.jobsNone")
            : d.jobs.failing.map((j) => (
                <div key={j.key}>
                  <span className="font-medium">{j.key}</span>
                  {j.error && (
                    <span className="block text-xs text-muted-foreground">
                      {j.error.slice(0, 160)}
                    </span>
                  )}
                </div>
              ))}
        </Stat>

        <Stat label={t("dashboard.providerEvents")}>
          <div className="font-medium">{d.providerEvents.unprocessed}</div>
          {d.providerEvents.oldestReceivedAt && (
            <div className="text-muted-foreground">
              {t("dashboard.providerEventsOldest")}{" "}
              {new Date(d.providerEvents.oldestReceivedAt).toLocaleString()}
            </div>
          )}
        </Stat>
      </div>
    </section>
  )
}
