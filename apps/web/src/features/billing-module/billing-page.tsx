import { useState } from "react"

import { endedCopyKey } from "./billing-ended"
import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Skeleton } from "@workspace/ui/components/skeleton"

import {
  useBillingActions,
  useBillingData,
  type BillingInvoiceView,
  type BuyerInterval,
} from "./billing-api"
import { isCurrentPaidPlan } from "./billing-current-plan"
import { trialLine } from "./billing-trial"
import { ReceiptDialog } from "./receipt-dialog"

const money = (minor: number, currency: string, language: string) =>
  `${(minor / 100).toLocaleString(`${language.split("-")[0]}-u-nu-latn`, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`

export function BillingPage({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const language = i18n.resolvedLanguage ?? i18n.language
  const data = useBillingData(orgId)
  const actions = useBillingActions(orgId)
  const [interval, setInterval] = useState<BuyerInterval>("monthly")
  const [currencyPick, setCurrencyPick] = useState<string>("")
  const [redirecting, setRedirecting] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [references, setReferences] = useState<Record<string, string>>({})
  const [proofs, setProofs] = useState<Record<string, string>>({})

  if (data.isLoading) return <Skeleton className="h-64 w-full" />
  if (data.isError || !data.overview)
    return <p className="text-destructive">{t("billing.error")}</p>

  const { overview, plans } = data
  const currencies = [
    ...new Set(plans.flatMap((p) => p.prices.map((x) => x.currency))),
  ]
  // The billing currency is chosen from the priced currencies a provider
  // accepts, never forced to the organisation's own currency (#1546): an
  // organisation whose currency has no plan prices upgrades paying in
  // another currency. Default to the first priced currency that is payable.
  const accepts = (p: (typeof overview.providers)[number], c: string) =>
    p.currencies.length === 0 || p.currencies.includes(c)
  const currency =
    currencyPick ||
    currencies.find((c) => overview.providers.some((p) => accepts(p, c))) ||
    currencies[0] ||
    ""
  const payable = overview.providers.filter((p) => accepts(p, currency))
  const redirect = payable.filter((p) => p.kind === "redirect")
  const transfer = payable.find((p) => p.kind === "manual_transfer")
  const paidFlag =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("paid") === "1"

  const pay = async (planId: string, provider: string) => {
    setRedirecting(true)
    try {
      window.location.assign(
        await actions.payWithGateway({ planId, currency, interval, provider })
      )
    } catch {
      setRedirecting(false)
    }
  }

  const openInvoices = overview.invoices.filter((i) => i.status === "open")

  /**
   * #1958: since #1922 the overview returns the newest **dead** subscription so the notice can name
   * it, and this page treated any non-null subscription as live - a current plan, a "paid until"
   * date in the past, and a Cancel action on something already ended. The ended test is the same one
   * `planNotice` uses, so the page and the shell banner cannot disagree about what "ended" means.
   */
  const sub = overview.subscription
  const endedSentence = sub
    ? endedCopyKey({
        status: sub.status,
        trialLapsedAt: sub.trialLapsedAt ?? null,
      })
    : null
  const ended = endedSentence !== null
  // #2253: the overview returns the trial status and end date; show both beside the plan name
  // instead of leaving a trialing organisation looking like a plain paid plan.
  const trial = sub ? trialLine(sub) : null

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-xl font-semibold">{t("billing.title")}</h1>

      {paidFlag && <Badge variant="secondary">{t("billing.paid")}</Badge>}

      <Card>
        <CardHeader>
          <CardDescription>
            {ended ? t("billing.planStatus") : t("billing.currentPlan")}
          </CardDescription>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {overview.subscription?.planName ?? t("billing.noPlan")}
            {trial && (
              <Badge variant="secondary">{t("billing.trialStatus")}</Badge>
            )}
          </CardTitle>
        </CardHeader>
        {endedSentence ? (
          // The sentence the shell shows, on the screen the owner opens to renew: no past "paid
          // until" date and no Cancel on a subscription that has already ended.
          <CardContent className="text-sm text-muted-foreground">
            {t(endedSentence)}
          </CardContent>
        ) : (
          <>
            {trial?.endsAt && (
              <CardContent className="text-sm text-muted-foreground">
                {t("billing.banner.trialEnds", {
                  date: new Date(trial.endsAt).toLocaleDateString(language),
                })}
              </CardContent>
            )}
            {overview.subscription?.currentPeriodEnd && (
              <CardContent className="text-sm text-muted-foreground">
                {t(
                  overview.subscription.cancelAtPeriodEnd
                    ? "billing.endsOn"
                    : "billing.renews",
                  {
                    date: new Date(
                      overview.subscription.currentPeriodEnd
                    ).toLocaleDateString(language),
                  }
                )}
              </CardContent>
            )}
            {overview.subscription?.currentPeriodEnd &&
              overview.subscription.status !== "created" && (
                <CardContent className="flex flex-wrap items-center gap-2">
                  {overview.subscription.cancelAtPeriodEnd ? (
                    <Button
                      variant="outline"
                      disabled={actions.pending}
                      onClick={() => void actions.resumePlan()}
                    >
                      {t("billing.resume")}
                    </Button>
                  ) : confirmCancel ? (
                    <>
                      <span className="text-sm">
                        {t("billing.cancelConfirm", {
                          date: overview.subscription.currentPeriodEnd
                            ? new Date(
                                overview.subscription.currentPeriodEnd
                              ).toLocaleDateString(language)
                            : "",
                        })}
                      </span>
                      <Button
                        variant="destructive"
                        disabled={actions.pending}
                        onClick={() => {
                          setConfirmCancel(false)
                          void actions.cancelPlan()
                        }}
                      >
                        {t("billing.cancelConfirmYes")}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setConfirmCancel(false)}
                      >
                        {t("billing.cancelConfirmNo")}
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      onClick={() => setConfirmCancel(true)}
                    >
                      {t("billing.cancel")}
                    </Button>
                  )}
                </CardContent>
              )}
          </>
        )}
      </Card>

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm">
          {t("billing.interval")}
          <NativeSelect
            value={interval}
            onChange={(e) => setInterval(e.target.value as BuyerInterval)}
          >
            <NativeSelectOption value="monthly">
              {t("billing.monthly")}
            </NativeSelectOption>
            <NativeSelectOption value="yearly">
              {t("billing.yearly")}
            </NativeSelectOption>
          </NativeSelect>
        </label>
        {currencies.length > 0 && (
          <label className="flex flex-col gap-1 text-sm">
            {t("billing.currency")}
            <NativeSelect
              value={currency}
              onChange={(e) => setCurrencyPick(e.target.value)}
            >
              {currencies.map((c) => (
                <NativeSelectOption key={c} value={c}>
                  {c}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        )}
      </div>

      {payable.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("billing.noMethods")}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((plan) => {
          const price = plan.prices.find(
            (x) => x.currency === currency && x.interval === interval
          )
          // The plan the organisation is already paying for is marked
          // current and offers no buy buttons (#1924); every other card,
          // including a lapsed plan's own card, keeps both pay paths.
          const current = isCurrentPaidPlan(overview.subscription, plan.id)
          return (
            <Card key={plan.id}>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {plan.name}
                  {current && (
                    <Badge variant="secondary">
                      {t("billing.currentPlan")}
                    </Badge>
                  )}
                </CardTitle>
                <CardDescription>
                  {price
                    ? `${money(price.amountMinor, price.currency, language)} ${
                        interval === "monthly"
                          ? t("billing.perMonth")
                          : t("billing.perYear")
                      }`
                    : t("billing.noPrice")}
                </CardDescription>
              </CardHeader>
              {!current && price && payable.length > 0 && (
                <CardContent className="flex flex-col gap-2">
                  {redirect.map((p) => (
                    <Button
                      key={p.code}
                      disabled={actions.pending || redirecting}
                      onClick={() => pay(plan.id, p.code)}
                    >
                      {redirecting
                        ? t("billing.redirecting")
                        : t("billing.payWith", { name: p.name })}
                    </Button>
                  ))}
                  {transfer && (
                    <Button
                      variant="outline"
                      disabled={actions.pending}
                      onClick={() =>
                        actions.startTransfer({
                          planId: plan.id,
                          currency,
                          interval,
                        })
                      }
                    >
                      {t("billing.payByTransfer")}
                    </Button>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {t("billing.paymentNote")}
                  </p>
                </CardContent>
              )}
            </Card>
          )
        })}
      </div>

      {actions.error && (
        <p className="text-sm text-destructive">{t("billing.error")}</p>
      )}

      {transfer && overview.bankTransfer && openInvoices.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("billing.bankTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-foreground">{t("billing.bankName")}</dt>
              <dd>{overview.bankTransfer.bankName}</dd>
              <dt className="text-muted-foreground">
                {t("billing.accountName")}
              </dt>
              <dd>{overview.bankTransfer.accountName}</dd>
              <dt className="text-muted-foreground">
                {t("billing.accountNumber")}
              </dt>
              <dd>{overview.bankTransfer.accountNumber}</dd>
              {overview.bankTransfer.iban && (
                <>
                  <dt className="text-muted-foreground">{t("billing.iban")}</dt>
                  <dd>{overview.bankTransfer.iban}</dd>
                </>
              )}
              {overview.bankTransfer.swift && (
                <>
                  <dt className="text-muted-foreground">
                    {t("billing.swift")}
                  </dt>
                  <dd>{overview.bankTransfer.swift}</dd>
                </>
              )}
            </dl>
            {overview.bankTransfer.instructions && (
              <p>{overview.bankTransfer.instructions}</p>
            )}
            {openInvoices
              .filter((i) => i.transferStatus !== "pending")
              .map((inv) => (
                <form
                  key={inv.id}
                  className="flex flex-col gap-2 border-t pt-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void actions.submitTransfer({
                      invoiceId: inv.id,
                      reference: references[inv.id] ?? "",
                      proofUrl: proofs[inv.id],
                    })
                  }}
                >
                  <div className="font-medium">
                    {inv.number} ·{" "}
                    {money(inv.totalMinor, inv.currency, language)}
                  </div>
                  {inv.transferStatus === "rejected" && (
                    <p className="text-destructive">
                      {t("billing.transferRejected", {
                        reason: inv.transferRejectReason ?? "",
                      })}
                    </p>
                  )}
                  <Input
                    required
                    minLength={3}
                    placeholder={t("billing.reference")}
                    value={references[inv.id] ?? ""}
                    onChange={(e) =>
                      setReferences({ ...references, [inv.id]: e.target.value })
                    }
                  />
                  <Input
                    type="url"
                    placeholder={t("billing.proofUrl")}
                    value={proofs[inv.id] ?? ""}
                    onChange={(e) =>
                      setProofs({ ...proofs, [inv.id]: e.target.value })
                    }
                  />
                  <Button type="submit" disabled={actions.pending}>
                    {t("billing.submitTransfer")}
                  </Button>
                </form>
              ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("billing.invoices")}</CardTitle>
        </CardHeader>
        <CardContent>
          {overview.invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("billing.noInvoices")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y text-sm">
              {overview.invoices.map((inv) => (
                <InvoiceRow key={inv.id} inv={inv} orgId={orgId} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function InvoiceRow({
  inv,
  orgId,
}: {
  inv: BillingInvoiceView
  orgId: string
}) {
  const { t, i18n } = useTranslation("organization")
  const language = i18n.resolvedLanguage ?? i18n.language
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span>
        {inv.number} {inv.planName ? `· ${inv.planName}` : ""}
      </span>
      <span className="flex items-center gap-2">
        {inv.transferStatus === "pending" && (
          <Badge variant="outline">{t("billing.transferPending")}</Badge>
        )}
        <Badge variant="secondary">{t(`billing.statuses.${inv.status}`)}</Badge>
        <span>{money(inv.totalMinor, inv.currency, language)}</span>
        {inv.status === "paid" && (
          <ReceiptDialog orgId={orgId} invoiceId={inv.id} />
        )}
      </span>
    </li>
  )
}
