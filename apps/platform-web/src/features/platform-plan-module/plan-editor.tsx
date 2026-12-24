import { useMemo, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ArrowLeft } from "lucide-react"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"
import { Textarea } from "@workspace/ui/components/textarea"

import { FormColumn } from "@/components/form-column"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import {
  getPlatformGetPlanQueryKey,
  getPlatformPlanDraftImpactQueryKey,
  getPlatformListPlansQueryKey,
  usePlatformGetCatalog,
  usePlatformPlanDraftImpact,
  usePlatformGetPlan,
  usePlatformPublishPlan,
  usePlatformRollbackPlan,
  usePlatformUpdatePlanDraft,
  usePlatformValidatePlanDraft,
} from "@/api"

import { useCurrentAdmin } from "../platform-auth-module"

import {
  diffEntries,
  hasChanges,
  toEntryMap,
  type EntryMap,
} from "./plan-draft"
import { PlanMarketing } from "./plan-marketing"
import { PlanMatrix } from "./plan-matrix"
import { PlanPrices } from "./plan-prices-section"
import {
  diffPrices,
  hasPriceChanges,
  toPriceMap,
  type PriceMap,
} from "./plan-prices"

type PlanEditorProps = { planId: string; onBack: () => void }

const DATE_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "medium" })

// Composition only: strings and API calls wired into the pure matrix.
export function PlanEditor({ planId, onBack }: PlanEditorProps) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-plan")
  const canPublish = hasPermission("publish:platform-plan")

  const planQuery = usePlatformGetPlan(planId)
  const catalogQuery = usePlatformGetCatalog()
  const saveDraft = usePlatformUpdatePlanDraft()
  const validate = usePlatformValidatePlanDraft()
  const publish = usePlatformPublishPlan()
  const rollback = usePlatformRollbackPlan()

  const plan = planQuery.data?.data
  const impactQuery = usePlatformPlanDraftImpact(planId, {
    query: { enabled: !!plan?.hasDraft },
  })
  const impact = plan?.hasDraft ? impactQuery.data?.data : undefined
  const canApplyNow = hasPermission("publish_now:platform-plan")
  const [applyNow, setApplyNow] = useState(false)
  const catalog = catalogQuery.data?.data

  // What the server holds now: the draft when one is open, else the published version.
  const saved: EntryMap = useMemo(
    () => toEntryMap((plan?.draft ?? plan?.published) as never),
    [plan]
  )
  const [edited, setEdited] = useState<EntryMap | null>(null)
  const current = edited ?? saved
  const change = diffEntries(saved, current)

  // Prices ride the same draft as the entitlements (#2095), so a price and a switch publish once.
  const savedPrices: PriceMap = useMemo(
    () => toPriceMap(plan?.draftPrices ?? plan?.publishedPrices),
    [plan]
  )
  const [editedPrices, setEditedPrices] = useState<PriceMap | null>(null)
  // Bumped on every refresh: it remounts the price section so typed text the server never
  // received is dropped (#2095 review, 8017502296).
  const [saveSeq, setSaveSeq] = useState(0)
  const currentPrices = editedPrices ?? savedPrices
  const priceChange = diffPrices(savedPrices, currentPrices)

  const dirty =
    (edited !== null && hasChanges(change)) ||
    (editedPrices !== null && hasPriceChanges(priceChange))

  const [reason, setReason] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [issues, setIssues] = useState<string[]>([])

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getPlatformGetPlanQueryKey(planId),
      }),
      queryClient.invalidateQueries({
        queryKey: getPlatformListPlansQueryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: getPlatformPlanDraftImpactQueryKey(planId),
      }),
    ])
    setEdited(null)
    setEditedPrices(null)
    setSaveSeq((n) => n + 1)
  }

  const run = async (action: () => Promise<string | null>) => {
    setError(null)
    setMessage(null)
    try {
      setMessage(await action())
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  const onSave = () =>
    run(async () => {
      await saveDraft.mutateAsync({
        planId,
        data: { ...change, ...priceChange },
      })
      await refresh()
      setIssues([])
      return t("plans.editor.saved")
    })

  const onValidate = () =>
    run(async () => {
      if (dirty)
        await saveDraft.mutateAsync({
          planId,
          data: { ...change, ...priceChange },
        })
      const res = await validate.mutateAsync({ planId })
      await refresh()
      setIssues(res.data.issues.map((i) => i.message))
      return res.data.issues.length === 0 ? t("plans.editor.validOk") : null
    })

  const onPublish = () =>
    run(async () => {
      if (dirty)
        await saveDraft.mutateAsync({
          planId,
          data: { ...change, ...priceChange },
        })
      const res = await publish.mutateAsync({
        planId,
        data: {
          ...(reason.trim() ? { reason: reason.trim() } : {}),
          ...(applyNow ? { applyNow: true } : {}),
        },
      })
      setReason("")
      setApplyNow(false)
      setIssues([])
      await refresh()
      return t("plans.editor.published_ok", {
        version: res.data.version,
        moved: res.data.movedNow,
        waiting: res.data.waitingForRenewal,
      })
    })

  const onRollback = (version: number) =>
    run(async () => {
      const res = await rollback.mutateAsync({
        planId,
        data: reason.trim() ? { version, reason: reason.trim() } : { version },
      })
      setReason("")
      await refresh()
      return t("plans.editor.published_ok", {
        version: res.data.version,
        moved: res.data.movedNow,
        waiting: res.data.waitingForRenewal,
      })
    })

  if (planQuery.isPending || catalogQuery.isPending || !plan || !catalog) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  const busy =
    saveDraft.isPending ||
    validate.isPending ||
    publish.isPending ||
    rollback.isPending
  const canPublishNow =
    canPublish &&
    (plan.hasDraft || dirty) &&
    (!applyNow || reason.trim().length > 0)

  return (
    <FormColumn className="space-y-6">
      <div className="space-y-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t("plans.backLabel")}
        </Button>
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold text-foreground">{plan.name}</h1>
          <Badge variant="outline" className="font-mono">
            {plan.code}
          </Badge>
          <span className="text-sm text-muted-foreground">
            {plan.publishedVersion === null
              ? t("plans.editor.unpublished")
              : t("plans.editor.published", { version: plan.publishedVersion })}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {plan.hasDraft
            ? t("plans.editor.draftOpen")
            : t("plans.editor.noDraft")}
        </p>
        {dirty && (
          <p className="text-sm text-foreground">{t("plans.editor.unsaved")}</p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {issues.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            <p className="font-medium">{t("plans.editor.issuesTitle")}</p>
            <ul className="list-disc pl-5">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <PlanMatrix
        catalog={catalog}
        value={current}
        onChange={setEdited}
        disabled={!canEdit || busy}
        copy={{
          modules: t("plans.editor.sections.modules"),
          features: t("plans.editor.sections.features"),
          limits: t("plans.editor.sections.limits"),
          limitHelp: t("plans.editor.limitHelp"),
          enumNone: t("plans.editor.enumNone"),
          retired: t("plans.editor.retired"),
        }}
      />

      <PlanMarketing planId={planId} canEdit={canEdit && !busy} />

      <PlanPrices
        value={currentPrices}
        onChange={setEditedPrices}
        disabled={!canEdit || busy}
        // Remounts the section after a save, so typed text the server never received is dropped
        // and every row shows the stored amount again (#2095 review, 8017502296).
        key={saveSeq}
        copy={{
          title: t("plans.editor.prices.title"),
          help: t("plans.editor.prices.help"),
          empty: t("plans.editor.prices.empty"),
          currency: t("plans.editor.prices.currency"),
          interval: t("plans.editor.prices.interval"),
          amount: t("plans.editor.prices.amount"),
          amountHelp: t("plans.editor.prices.amountHelp"),
          add: t("plans.editor.prices.add"),
          remove: t("plans.editor.prices.remove"),
          invalidAmount: t("plans.editor.prices.invalidAmount"),
          duplicate: t("plans.editor.prices.duplicate"),
          monthly: t("plans.editor.prices.monthly"),
          yearly: t("plans.editor.prices.yearly"),
        }}
      />

      {plan.hasDraft && !dirty && impact && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <h2 className="text-sm font-medium text-foreground">
            {t("plans.editor.impact.title")}
          </h2>
          <ul className="text-sm text-muted-foreground">
            <li>
              {t("plans.editor.impact.subscribers", {
                count: impact.subscribers,
              })}
            </li>
            <li>
              {t("plans.editor.impact.gainOnly", { count: impact.gainOnly })}
            </li>
            <li>{t("plans.editor.impact.losing", { count: impact.losing })}</li>
            <li>
              {t("plans.editor.impact.unchanged", { count: impact.unchanged })}
            </li>
          </ul>
          <ul className="space-y-1 text-sm">
            {impact.changes.map((c) => (
              <li key={c.key} className="flex items-center gap-2">
                <Badge
                  variant={c.kind === "loss" ? "destructive" : "secondary"}
                >
                  {t(`plans.editor.impact.${c.kind}`)}
                </Badge>
                <span className="font-mono text-xs">
                  {t("plans.editor.impact.change", {
                    key: c.key,
                    before: String(c.before),
                    after: String(c.after),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plan.hasDraft && dirty && (
        <p className="text-sm text-muted-foreground">
          {t("plans.editor.impact.saveFirst")}
        </p>
      )}

      {canEdit && (
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="plan-reason">{t("plans.editor.reasonLabel")}</Label>
            <Textarea
              id="plan-reason"
              value={reason}
              maxLength={500}
              placeholder={t("plans.editor.reasonPlaceholder")}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {canApplyNow && (
            <div className="flex items-start gap-2">
              <Checkbox
                id="plan-apply-now"
                checked={applyNow}
                onCheckedChange={(v) => setApplyNow(v === true)}
              />
              <div>
                <Label htmlFor="plan-apply-now">
                  {t("plans.editor.applyNow")}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {t("plans.editor.applyNowHelp")}
                </p>
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={onSave}
              disabled={busy || !dirty}
            >
              {saveDraft.isPending
                ? t("plans.editor.savingDraft")
                : t("plans.editor.saveDraft")}
            </Button>
            <Button
              variant="outline"
              onClick={onValidate}
              disabled={busy || !(plan.hasDraft || dirty)}
            >
              {t("plans.editor.validate")}
            </Button>
            {canPublish && (
              <Button onClick={onPublish} disabled={busy || !canPublishNow}>
                {publish.isPending
                  ? t("plans.editor.publishing")
                  : t("plans.editor.publish")}
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-sm font-medium text-foreground">
          {t("plans.history.title")}
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("plans.history.version")}</TableHead>
              <TableHead>{t("plans.history.status")}</TableHead>
              <TableHead>{t("plans.history.reason")}</TableHead>
              <TableHead>{t("plans.history.when")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.versions.map((v) => (
              <TableRow key={v.version}>
                <TableCell>v{v.version}</TableCell>
                <TableCell>
                  {t(
                    `plans.history.status_${v.status as "published" | "draft" | "superseded"}`
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {v.reason}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {v.publishedAt
                    ? DATE_FORMAT.format(new Date(v.publishedAt))
                    : ""}
                </TableCell>
                <TableCell className="text-right">
                  {canPublish && v.status === "superseded" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      title={t("plans.history.rollbackHint")}
                      disabled={busy || plan.hasDraft}
                      onClick={() => onRollback(v.version)}
                    >
                      {rollback.isPending
                        ? t("plans.history.rollingBack")
                        : t("plans.history.rollback")}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </FormColumn>
  )
}
