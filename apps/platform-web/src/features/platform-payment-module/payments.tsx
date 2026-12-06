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
  getPlatformGetBankDetailsQueryKey,
  getPlatformListPaymentsQueryKey,
  usePlatformGetBankDetails,
  usePlatformSetBankDetails,
  usePlatformConfirmPayment,
  usePlatformListPayments,
  usePlatformListProviderEvents,
  usePlatformRejectPayment,
  usePlatformRefundPayment,
  usePlatformReplayProviderEvent,
  getPlatformListProviderEventsQueryKey,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

import { BillingOverview } from "./billing-overview"
import { Invoices } from "./invoices"
import { LegalDetails } from "./legal-details"

const STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "rejected",
  "refunded",
] as const

interface Pay {
  id: string
  orgName: string
  orgCode: string
  invoiceNumber: string | null
  provider: string
  status: (typeof STATUSES)[number]
  amountMinor: number
  currency: string
  transferReference: string | null
  proofFileKey: string | null
  rejectReason: string | null
  /** What the gateway said when it failed the payment. */
  failureReason: string | null
  failedAt: string | null
  refundReason: string | null
  createdAt: string
}

interface GatewayEvent {
  id: string
  provider: string
  eventId: string
  type: string
  outcome: string | null
  error: string | null
  receivedAt: string
  payload: Record<string, unknown>
}

const OUTCOMES = ["applied", "stale", "unmatched", "ignored", "failed"] as const

function GatewayEvents() {
  const { t } = useTranslation("platform-admin")
  const [outcome, setOutcome] = useState("")
  const query = usePlatformListProviderEvents(
    outcome ? { outcome: outcome as (typeof OUTCOMES)[number] } : undefined
  )
  const items = (query.data?.data.items ?? []) as GatewayEvent[]
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const replay = usePlatformReplayProviderEvent()
  const [replayMsg, setReplayMsg] = useState<string | null>(null)
  const onReplay = async (id: string) => {
    setReplayMsg(null)
    try {
      await replay.mutateAsync({ eventId: id })
      setReplayMsg(t("payments.events.replayed"))
      void queryClient.invalidateQueries({
        queryKey: getPlatformListProviderEventsQueryKey(),
      })
    } catch (err) {
      setReplayMsg(parseApiError(err).message || t("auth.signIn.genericError"))
    }
  }
  return (
    <section className="space-y-3 border-t pt-4">
      <div>
        <h2 className="text-base font-semibold text-foreground">
          {t("payments.events.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("payments.events.description")}
        </p>
      </div>
      <NativeSelect
        value={outcome}
        onChange={(e) => setOutcome(e.target.value)}
      >
        <NativeSelectOption value="">
          {t("payments.events.allOutcomes")}
        </NativeSelectOption>
        {OUTCOMES.map((v) => (
          <NativeSelectOption key={v} value={v}>
            {v}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {replayMsg && (
        <Alert>
          <AlertDescription>{replayMsg}</AlertDescription>
        </Alert>
      )}
      {query.isPending && <Spinner className="size-4" />}
      {!query.isPending && items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t("payments.events.none")}
        </p>
      )}
      {items.map((e) => (
        <details key={e.id} className="rounded-md border p-3 text-sm">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2">
            <Badge variant="outline">{e.provider}</Badge>
            <span>{e.type}</span>
            <Badge
              variant={e.outcome === "failed" ? "destructive" : "secondary"}
            >
              {e.outcome ?? "-"}
            </Badge>
            <span className="text-muted-foreground">
              {new Date(e.receivedAt).toLocaleString()}
            </span>
          </summary>
          {e.error && <p className="mt-2 text-destructive">{e.error}</p>}
          {(e.outcome === "failed" || e.outcome === "unmatched") &&
            hasPermission("replay:platform-provider-event") && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                disabled={replay.isPending}
                onClick={() => void onReplay(e.id)}
              >
                {t("payments.events.replay")}
              </Button>
            )}
          <pre className="mt-2 overflow-auto rounded bg-muted p-2 text-xs">
            {JSON.stringify(e.payload, null, 2)}
          </pre>
        </details>
      ))}
    </section>
  )
}

const money = (minor: number, currency: string) =>
  `${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })} ${currency}`

function PayRow({
  p,
  onDone,
  onError,
}: {
  p: Pay
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const confirm = usePlatformConfirmPayment()
  const reject = usePlatformRejectPayment()
  const refund = usePlatformRefundPayment()
  // One key per attempt: a retry after a timeout cannot refund twice. A new key only after success.
  const [refundKey, setRefundKey] = useState(() => crypto.randomUUID())
  const [text, setText] = useState("")
  const canRefund =
    p.status === "succeeded" && hasPermission("refund:platform-payment")
  const canReview =
    p.status === "pending" && hasPermission("confirm_manual:platform-payment")
  const busy = confirm.isPending || reject.isPending || refund.isPending

  const run = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn()
      setText("")
      onDone(done)
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-2 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{p.orgName}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {p.orgCode}
        </span>
        <Badge variant="outline">{p.provider}</Badge>
        <Badge variant={p.status === "rejected" ? "destructive" : "secondary"}>
          {t(`payments.status.${p.status}`)}
        </Badge>
        <span className="text-sm font-medium">
          {money(p.amountMinor, p.currency)}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("payments.invoice")}: {p.invoiceNumber ?? "-"} |{" "}
        {t("payments.reference")}: {p.transferReference ?? "-"} |{" "}
        {t("payments.proof")}: {p.proofFileKey ?? "-"}
        {p.rejectReason ? ` | ${p.rejectReason}` : ""}
        {p.refundReason ? ` | ${p.refundReason}` : ""}
      </p>
      {/* Only when the gateway told us why; a bare "Failed" beats a placeholder line. */}
      {p.status === "failed" && p.failureReason && (
        <p className="text-xs break-words text-destructive">
          {t("payments.failureReason")}: {p.failureReason}
          {p.failedAt ? ` (${new Date(p.failedAt).toLocaleString()})` : ""}
        </p>
      )}
      {canRefund && (
        <div className="max-w-md space-y-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("payments.refundReason")}
          />
          <p className="text-xs text-muted-foreground">
            {t("payments.refundNote")}
          </p>
          <Button
            size="sm"
            variant="destructive"
            disabled={busy || text.trim().length < 3}
            onClick={() =>
              run(
                () =>
                  refund
                    .mutateAsync({
                      paymentId: p.id,
                      data: { reason: text.trim(), idempotencyKey: refundKey },
                    })
                    .then(() => setRefundKey(crypto.randomUUID())),
                t("payments.refunded")
              )
            }
          >
            {t("payments.refund")}
          </Button>
        </div>
      )}
      {canReview && (
        <div className="max-w-md space-y-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("payments.reason")}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    confirm.mutateAsync({
                      paymentId: p.id,
                      data:
                        text.trim().length >= 3 ? { note: text.trim() } : {},
                    }),
                  t("payments.confirmed")
                )
              }
            >
              {t("payments.confirm")}
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || text.trim().length < 3}
              onClick={() =>
                run(
                  () =>
                    reject.mutateAsync({
                      paymentId: p.id,
                      data: { reason: text.trim() },
                    }),
                  t("payments.rejected")
                )
              }
            >
              {t("payments.reject")}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

const BANK_FIELDS = [
  "bankName",
  "accountName",
  "accountNumber",
  "iban",
  "swift",
  "instructions",
] as const
type BankForm = Record<(typeof BANK_FIELDS)[number], string>
const EMPTY_BANK: BankForm = {
  bankName: "",
  accountName: "",
  accountNumber: "",
  iban: "",
  swift: "",
  instructions: "",
}

function BankEditor({
  initial,
  canEdit,
  onDone,
  onError,
}: {
  initial: BankForm
  canEdit: boolean
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const save = usePlatformSetBankDetails()
  const [form, setForm] = useState<BankForm>(initial)
  const valid =
    form.bankName.trim() && form.accountName.trim() && form.accountNumber.trim()

  const submit = async () => {
    const data = Object.fromEntries(
      BANK_FIELDS.map((k) => [k, form[k].trim()]).filter(([, v]) => v)
    ) as BankForm
    try {
      await save.mutateAsync({ data })
      void queryClient.invalidateQueries({
        queryKey: getPlatformGetBankDetailsQueryKey(),
      })
      onDone(t("payments.bankSaved"))
    } catch (e) {
      onError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="max-w-xl space-y-2 rounded-md border p-4">
      <h2 className="text-sm font-semibold">{t("payments.bankTitle")}</h2>
      <p className="text-xs text-muted-foreground">{t("payments.bankHelp")}</p>
      {BANK_FIELDS.map((k) => (
        <Input
          key={k}
          value={form[k]}
          disabled={!canEdit}
          placeholder={t(`payments.${k}`)}
          onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
        />
      ))}
      {canEdit && (
        <Button size="sm" disabled={!valid || save.isPending} onClick={submit}>
          {t("payments.bankSave")}
        </Button>
      )}
    </div>
  )
}

function BankDetails(props: {
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { hasPermission } = useCurrentAdmin()
  const query = usePlatformGetBankDetails()
  if (!hasPermission("read:platform-payment-provider") || query.isPending)
    return null
  return (
    <BankEditor
      initial={{ ...EMPTY_BANK, ...(query.data?.data.details ?? {}) }}
      canEdit={hasPermission("update:platform-payment-provider")}
      {...props}
    />
  )
}

/** Payments: review manual transfers, confirm or reject (A5-02). */
export function Payments() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [status, setStatus] = useState("pending")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const query = usePlatformListPayments(
    status ? { status: status as (typeof STATUSES)[number] } : {}
  )

  const done = (m: string) => {
    setError(null)
    setMessage(m)
    void queryClient.invalidateQueries({
      queryKey: getPlatformListPaymentsQueryKey(),
    })
  }
  const failed = (m: string) => {
    setMessage(null)
    setError(m)
  }
  const items = (query.data?.data.items ?? []) as Pay[]

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("payments.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("payments.description")}
        </p>
      </div>
      <BillingOverview />
      <BankDetails onDone={done} onError={failed} />
      <LegalDetails onDone={done} onError={failed} />
      <NativeSelect value={status} onChange={(e) => setStatus(e.target.value)}>
        <NativeSelectOption value="">
          {t("payments.allStatuses")}
        </NativeSelectOption>
        {STATUSES.map((v) => (
          <NativeSelectOption key={v} value={v}>
            {t(`payments.status.${v}`)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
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
        <p className="text-sm text-muted-foreground">{t("payments.none")}</p>
      )}
      {items.map((p) => (
        <PayRow key={p.id} p={p} onDone={done} onError={failed} />
      ))}
      <Invoices />
      <GatewayEvents />
    </div>
  )
}
