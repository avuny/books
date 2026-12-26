import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Spinner } from "@workspace/ui/components/spinner"

import {
  getPlatformListSubscriptionsQueryKey,
  platformExportSubscriptions,
  usePlatformCancelSubscription,
  usePlatformChangeSubscriptionPlan,
  usePlatformListPlans,
  usePlatformListSubscriptions,
  usePlatformResumeSubscription,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"
import { SubscriptionRowHeader, rowControls } from "./subscriptions-row"

const STATUSES = [
  "created",
  "trialing",
  "active",
  "past_due",
  "canceling",
  "canceled",
  "expired",
] as const

/** A row on the screen. `source` says whether it is a subscription or the third state (#1446): an
 * organization with entitlements and no subscription, whose plan, status and id are then absent. */
interface Sub {
  id: string
  orgName: string
  orgCode: string
  planName: string | null
  planCode: string | null
  status: (typeof STATUSES)[number] | null
  provider: string | null
  trialEndsAt: string | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  pastDueSince: string | null
  source: "subscription" | "entitlement"
}

const day = (v: string | null) => (v ? new Date(v).toLocaleDateString() : "-")

function SubRow({
  s,
  onDone,
  onError,
}: {
  s: Sub
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const plans = usePlatformListPlans().data?.data ?? []
  const cancel = usePlatformCancelSubscription()
  const resume = usePlatformResumeSubscription()
  const change = usePlatformChangeSubscriptionPlan()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [planId, setPlanId] = useState("")

  const { entitlementOnly, canCancel, canResume, canChange } = rowControls(s, {
    cancel: hasPermission("cancel:platform-subscription"),
    resume: hasPermission("resume:platform-subscription"),
    change: hasPermission("change:platform-subscription"),
  })
  const busy = cancel.isPending || resume.isPending || change.isPending

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      setReason("")
      setOpen(false)
      onDone(done)
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-2 rounded-md border p-4">
      <SubscriptionRowHeader
        row={s}
        statusLabel={s.status ? t(`subscriptions.status.${s.status}`) : ""}
        entitlementMarker={t("subscriptions.entitlementOnly")}
      />
      {/* An entitlement-only row has no trial and no period, so the line would be two dashes. */}
      {!entitlementOnly && (
        <p className="text-xs text-muted-foreground">
          {t("subscriptions.trialEnds")}: {day(s.trialEndsAt)} |{" "}
          {t("subscriptions.periodEnd")}: {day(s.currentPeriodEnd)}
          {s.pastDueSince
            ? ` | ${t("subscriptions.pastDueSince")}: ${day(s.pastDueSince)}`
            : ""}
        </p>
      )}
      {(canCancel || canResume || canChange) && (
        <>
          <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>
            {open ? t("subscriptions.close") : t("subscriptions.actions")}
          </Button>
          {open && (
            <div className="max-w-md space-y-2">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("subscriptions.reason")}
              />
              <div className="flex flex-wrap gap-2">
                {canCancel && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() =>
                        run(
                          () =>
                            cancel.mutateAsync({
                              subscriptionId: s.id,
                              data: { immediately: false, reason },
                            }),
                          t("subscriptions.cancelScheduled")
                        )
                      }
                    >
                      {t("subscriptions.cancelAtEnd")}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy || reason.trim().length < 3}
                      onClick={() =>
                        run(
                          () =>
                            cancel.mutateAsync({
                              subscriptionId: s.id,
                              data: { immediately: true, reason },
                            }),
                          t("subscriptions.canceledNow")
                        )
                      }
                    >
                      {t("subscriptions.cancelNow")}
                    </Button>
                  </>
                )}
                {canResume && (
                  <Button
                    size="sm"
                    disabled={busy || reason.trim().length < 3}
                    onClick={() =>
                      run(
                        () =>
                          resume.mutateAsync({
                            subscriptionId: s.id,
                            data: { reason },
                          }),
                        t("subscriptions.resumed")
                      )
                    }
                  >
                    {t("subscriptions.resume")}
                  </Button>
                )}
              </div>
              {canChange && (
                <div className="space-y-2">
                  <NativeSelect
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                  >
                    <NativeSelectOption value="">
                      {t("subscriptions.choosePlan")}
                    </NativeSelectOption>
                    {plans.map((p) => (
                      <NativeSelectOption key={p.id} value={p.id}>
                        {p.name} ({p.code})
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <Button
                    size="sm"
                    disabled={busy || !planId || reason.trim().length < 3}
                    onClick={() =>
                      run(
                        () =>
                          change.mutateAsync({
                            subscriptionId: s.id,
                            data: { planId, reason },
                          }),
                        t("subscriptions.changed")
                      )
                    }
                  >
                    {t("subscriptions.change")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Subscriptions: filter, search, cancel, resume, change plan (A4-04). */
export function Subscriptions() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [status, setStatus] = useState("")
  const [q, setQ] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const params = {
    ...(status ? { status: status as (typeof STATUSES)[number] } : {}),
    ...(q.trim() ? { q: q.trim() } : {}),
  }
  const query = usePlatformListSubscriptions(params)

  const done = (m: string) => {
    setError(null)
    setMessage(m)
    void queryClient.invalidateQueries({
      queryKey: getPlatformListSubscriptionsQueryKey(),
    })
  }
  const failed = (m: string) => {
    setMessage(null)
    setError(m)
  }
  const items = (query.data?.data.items ?? []) as Sub[]
  const [busy, setBusy] = useState(false)

  // A7-01c: same filters as the list above, so the file matches the screen. Gated on
  // read:platform-subscription, the key the screen already needs.
  const download = async () => {
    setError(null)
    setBusy(true)
    try {
      const res = await platformExportSubscriptions(params)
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
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("subscriptions.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("subscriptions.description")}
        </p>
      </div>
      <div className="flex max-w-xl flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("subscriptions.search")}
          className="w-64"
        />
        <NativeSelect
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <NativeSelectOption value="">
            {t("subscriptions.allStatuses")}
          </NativeSelectOption>
          {STATUSES.map((v) => (
            <NativeSelectOption key={v} value={v}>
              {t(`subscriptions.status.${v}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void download()}
        >
          {busy ? t("subscriptions.exporting") : t("subscriptions.export")}
        </Button>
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
      {query.isPending && <Spinner className="size-4" />}
      {!query.isPending && items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("subscriptions.none")}
        </p>
      )}
      {items.map((s) => (
        <SubRow key={s.id} s={s} onDone={done} onError={failed} />
      ))}
    </div>
  )
}
