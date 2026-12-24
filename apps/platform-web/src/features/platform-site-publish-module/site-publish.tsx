import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import type {
  SitePublishIssue,
  SiteVersionSummary,
} from "@avuny/contracts/platform-admin"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import { useCurrentAdmin } from "@/features/platform-auth-module"
import { checkOutcome, type PublishGateState } from "./publish-gate"
import {
  getPlatformListSiteVersionsQueryKey,
  usePlatformCheckSitePublish,
  usePlatformListSiteVersions,
  usePlatformPublishSite,
  usePlatformRollbackSite,
} from "@/api"

const formatWhen = (iso: string | null) =>
  iso === null ? "" : new Date(iso).toLocaleString()

/**
 * Publish panel (A8-02c). Publishing is public and irreversible in the sense that the landing
 * serves whatever is published, so the panel always offers the pre-flight check first, and a
 * rollback is a new version with a reason rather than a deletion.
 */
export function SitePublishPanel() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canPublish = hasPermission("publish:platform-site")
  const canRollback = hasPermission("rollback:platform-site")

  const [reason, setReason] = useState("")
  const [issues, setIssues] = useState<SitePublishIssue[] | null>(null)
  const [confirm, setConfirm] = useState<Extract<
    PublishGateState,
    { kind: "confirm" }
  > | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [rollbackOf, setRollbackOf] = useState<SiteVersionSummary | null>(null)
  const [rollbackReason, setRollbackReason] = useState("")

  const versions = usePlatformListSiteVersions()
  const refresh = () =>
    void queryClient.invalidateQueries({
      queryKey: getPlatformListSiteVersionsQueryKey(),
    })

  // The pre-flight is called from the publish path rather than a button of its own, and each caller
  // decides what its answer means (#1028 review).
  const check = usePlatformCheckSitePublish({
    mutation: {
      onError: (cause) => {
        setConfirm(null)
        setError(parseApiError(cause).message ?? t("site.publish.checkFailed"))
      },
    },
  })

  const publish = usePlatformPublishSite({
    mutation: {
      onSuccess: (response) => {
        const result = response.data
        setError(null)
        setIssues(null)
        setConfirm(null)
        setReason("")
        setNotice(
          result?.changed
            ? t("site.publish.published")
            : t("site.publish.unchanged")
        )
        refresh()
      },
      onError: (cause) => {
        setNotice(null)
        setConfirm(null)
        setError(parseApiError(cause).message ?? "Request failed")
      },
    },
  })

  const rollback = usePlatformRollbackSite({
    mutation: {
      onSuccess: () => {
        setError(null)
        setNotice(t("site.publish.rolledBack"))
        setRollbackOf(null)
        setRollbackReason("")
        refresh()
      },
      onError: (cause) =>
        setError(parseApiError(cause).message ?? "Request failed"),
    },
  })

  const rows: SiteVersionSummary[] = versions.data?.data ?? []
  const published = rows.find((row) => row.status === "published") ?? null

  /** The publish button: run the pre-flight, then refuse or ask for a confirmation. */
  const startPublish = () => {
    setError(null)
    setNotice(null)
    setConfirm(null)
    check.mutate(undefined, {
      onSuccess: (response) => {
        const outcome = checkOutcome(response.data)
        if (outcome.kind === "error") {
          setIssues(null)
          setError(t("site.publish.checkFailed"))
          return
        }
        if (outcome.kind === "issues") {
          setIssues(outcome.issues)
          return
        }
        setIssues([])
        setConfirm(outcome)
      },
    })
  }

  /**
   * The confirmation: check again and publish only if the draft is still the one that was confirmed.
   * Publishing assembles the snapshot at publish time, so without this the operator could confirm a
   * hash and page count that are not what goes live.
   */
  const confirmPublish = () => {
    const confirmed = confirm
    if (confirmed === null) return
    setError(null)
    setNotice(null)
    check.mutate(undefined, {
      onSuccess: (response) => {
        const outcome = checkOutcome(response.data)
        if (outcome.kind === "error") {
          setConfirm(null)
          setError(t("site.publish.checkFailed"))
          return
        }
        if (outcome.kind === "issues") {
          setIssues(outcome.issues)
          setConfirm(null)
          setError(t("site.publish.draftMoved"))
          return
        }
        if (outcome.contentHash !== confirmed.contentHash) {
          setIssues([])
          setConfirm(outcome)
          setError(t("site.publish.draftMoved"))
          return
        }
        publish.mutate({ data: reason.trim() ? { reason: reason.trim() } : {} })
      },
    })
  }

  return (
    <div className="space-y-5">
      <h1 className="text-lg font-semibold text-foreground">
        {t("site.publish.title")}
      </h1>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t("site.publish.live")}</h2>
        {versions.isPending ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner className="size-4" />
            {t("shell.loading")}
          </div>
        ) : published === null ? (
          <p className="text-sm text-muted-foreground">
            {t("site.publish.neverPublished")}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("site.publish.liveSince", {
              when: formatWhen(published.publishedAt),
            })}
            {published.reason ? ` · ${published.reason}` : ""}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t("site.publish.draft")}</h2>
        <div className="space-y-1">
          <Label className="text-xs">{t("site.publish.reason")}</Label>
          <Input
            value={reason}
            maxLength={500}
            disabled={!canPublish}
            placeholder={t("site.publish.reasonPlaceholder")}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <div className="flex gap-2">
          {/* Publishing runs the pre-flight first, so the check is part of this path rather than
              a button beside it that gates nothing (#1028). Nothing is published until the
              confirmation below is accepted. */}
          <Button
            type="button"
            size="sm"
            disabled={!canPublish || check.isPending || publish.isPending}
            onClick={startPublish}
          >
            {check.isPending
              ? t("site.publish.checking")
              : publish.isPending
                ? t("site.publish.publishing")
                : t("site.publish.publish")}
          </Button>
        </div>
        {issues !== null ? (
          issues.length === 0 ? (
            <Alert>
              <AlertDescription>{t("site.publish.noIssues")}</AlertDescription>
            </Alert>
          ) : (
            <Alert variant="destructive">
              <AlertDescription>
                <p className="font-medium">
                  {t("site.publish.issues", { count: issues.length })}
                </p>
                <ul className="mt-1 list-disc space-y-1 ps-4 text-xs">
                  {issues.map((issue) => (
                    <li key={`${issue.rule}:${issue.path}`}>
                      <span className="font-mono">{issue.rule}</span>{" "}
                      <span className="font-mono">{issue.path}</span>{" "}
                      {issue.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          )
        ) : null}
        {confirm !== null ? (
          <section className="space-y-2 rounded-md border p-3">
            <h2 className="text-sm font-semibold">
              {t("site.publish.confirmTitle")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("site.publish.confirmPages", { count: confirm.pageCount })}
            </p>
            <p className="text-xs text-muted-foreground">
              {confirm.liveHash === null
                ? t("site.publish.confirmFirstPublish")
                : confirm.unchanged
                  ? t("site.publish.confirmUnchanged")
                  : t("site.publish.confirmHash", {
                      from: confirm.liveHash.slice(0, 12),
                      to: confirm.contentHash.slice(0, 12),
                    })}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={publish.isPending || check.isPending}
                onClick={confirmPublish}
              >
                {publish.isPending
                  ? t("site.publish.publishing")
                  : check.isPending
                    ? t("site.publish.checking")
                    : t("site.publish.confirm")}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={publish.isPending}
                onClick={() => setConfirm(null)}
              >
                {t("site.publish.cancel")}
              </Button>
            </div>
          </section>
        ) : null}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t("site.publish.history")}</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("site.publish.noHistory")}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-start text-xs text-muted-foreground">
                <th className="py-1 pe-3 text-start font-medium">
                  {t("site.publish.when")}
                </th>
                <th className="py-1 pe-3 text-start font-medium">
                  {t("site.publish.status")}
                </th>
                <th className="hidden py-1 pe-3 text-start font-medium sm:table-cell">
                  {t("site.publish.reason")}
                </th>
                <th className="py-1 pe-3 text-start font-medium">
                  {t("site.publish.hash")}
                </th>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <td className="py-1 pe-3">
                    {formatWhen(row.publishedAt ?? row.createdAt)}
                  </td>
                  <td className="py-1 pe-3">
                    <Badge
                      variant={
                        row.status === "published" ? "default" : "secondary"
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                  <td className="hidden py-1 pe-3 text-muted-foreground sm:table-cell">
                    {row.reason ?? ""}
                  </td>
                  <td className="py-1 pe-3 font-mono text-xs text-muted-foreground">
                    {row.contentHash.slice(0, 12)}
                  </td>
                  <td className="py-1 text-end">
                    {canRollback && row.status !== "published" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setRollbackOf(row)
                          setRollbackReason("")
                        }}
                      >
                        {t("site.publish.rollback")}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {rollbackOf !== null ? (
        <section className="space-y-2 rounded-md border p-3">
          <h2 className="text-sm font-semibold">
            {t("site.publish.rollbackTitle", {
              when: formatWhen(rollbackOf.publishedAt ?? rollbackOf.createdAt),
            })}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("site.publish.rollbackHint")}
          </p>
          <div className="space-y-1">
            <Label className="text-xs">{t("site.publish.reason")}</Label>
            <Input
              value={rollbackReason}
              maxLength={500}
              onChange={(event) => setRollbackReason(event.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={
                rollbackReason.trim().length === 0 || rollback.isPending
              }
              onClick={() =>
                rollback.mutate({
                  data: {
                    versionId: rollbackOf.id,
                    reason: rollbackReason.trim(),
                  },
                })
              }
            >
              {rollback.isPending
                ? t("site.publish.rollingBack")
                : t("site.publish.rollbackConfirm")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={rollback.isPending}
              onClick={() => setRollbackOf(null)}
            >
              {t("site.publish.cancel")}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  )
}
