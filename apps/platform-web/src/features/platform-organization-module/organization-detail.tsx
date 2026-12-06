import { Link } from "@tanstack/react-router"
import { ArrowLeft } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Spinner } from "@workspace/ui/components/spinner"

import { usePlatformGetOrganization } from "@/api"

import { OrganizationActions } from "./organization-actions"

const Field = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div>
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className="text-sm">{value ?? "-"}</div>
  </div>
)

/** One organization: members, subscription, modules, overrides, limits (A4-01). Read only. */
export function OrganizationDetail({ orgId }: { orgId: string }) {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformGetOrganization(orgId)
  const o = query.data?.data

  if (query.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{t("organizations.notFound")}</AlertDescription>
      </Alert>
    )
  }
  if (query.isPending || !o) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }
  const day = (v: string | null) => (v ? v.slice(0, 10) : null)

  return (
    <div className="space-y-6">
      <Link
        to="/organizations"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="size-4" />
        {t("organizations.title")}
      </Link>
      <div>
        <h1 className="text-lg font-semibold text-foreground">{o.name}</h1>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {o.code}
          </span>
          <Badge variant={o.status === "active" ? "secondary" : "outline"}>
            {o.status}
          </Badge>
          {o.accessState && <Badge variant="outline">{o.accessState}</Badge>}
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Field label={t("organizations.columns.owner")} value={o.ownerEmail} />
        <Field
          label={t("organizations.detail.country")}
          value={o.countryCode}
        />
        <Field
          label={t("organizations.detail.currency")}
          value={o.defaultCurrency}
        />
        <Field label={t("organizations.detail.timezone")} value={o.timezone} />
        <Field
          label={t("organizations.columns.created")}
          value={day(o.createdAt)}
        />
        <Field
          label={t("organizations.detail.trialUsed")}
          value={day(o.trialUsedAt)}
        />
        <Field
          label={t("organizations.detail.graceUntil")}
          value={day(o.limitsGraceUntil)}
        />
        <Field
          label={t("organizations.columns.members")}
          value={t("organizations.detail.membersBreakdown", o.members)}
        />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">
          {t("organizations.detail.subscription")}
        </h2>
        {o.subscription ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Field
              label={t("organizations.columns.plan")}
              value={o.subscription.planCode}
            />
            <Field
              label={t("organizations.detail.status")}
              value={o.subscription.status}
            />
            <Field
              label={t("organizations.detail.version")}
              value={
                o.subscription.planVersion === null
                  ? t("organizations.detail.unpinned")
                  : `v${o.subscription.planVersion}`
              }
            />
            <Field
              label={t("organizations.detail.pendingVersion")}
              value={
                o.subscription.pendingPlanVersion === null
                  ? null
                  : `v${o.subscription.pendingPlanVersion}`
              }
            />
            <Field
              label={t("organizations.detail.trialEnds")}
              value={day(o.subscription.trialEndsAt)}
            />
            <Field
              label={t("organizations.detail.periodStart")}
              value={day(o.subscription.currentPeriodStart)}
            />
            <Field
              label={t("organizations.detail.periodEnd")}
              value={day(o.subscription.currentPeriodEnd)}
            />
            <Field
              label={t("organizations.detail.cancelAtEnd")}
              value={
                o.subscription.cancelAtPeriodEnd
                  ? t("organizations.detail.yes")
                  : t("organizations.detail.no")
              }
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("organizations.detail.noSubscription")}
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">
          {t("organizations.detail.modules")}
        </h2>
        {o.modules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("organizations.detail.modulesDefault")}
          </p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {o.modules.map((m) => (
              <Badge key={m.key} variant={m.enabled ? "secondary" : "outline"}>
                {m.key} {m.enabled ? "on" : "off"}
              </Badge>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">
          {t("organizations.detail.overrides")}
        </h2>
        {o.overrides.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("organizations.detail.noOverrides")}
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {o.overrides.map((x) => (
              <li key={x.key}>
                <span className="font-mono text-xs">{x.key}</span> ={" "}
                {String(x.value)}
                <span className="text-muted-foreground">
                  {" "}
                  ({x.reason}
                  {x.expiresAt
                    ? `, ${t("organizations.detail.until")} ${day(x.expiresAt)}`
                    : ""}
                  )
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium">
          {t("organizations.detail.limits")}
        </h2>
        {o.limits.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("organizations.detail.noLimits")}
          </p>
        ) : (
          <ul className="space-y-1 text-sm">
            {o.limits.map((l) => (
              <li key={l.key}>
                <span className="font-mono text-xs">{l.key}</span> ={" "}
                {String(l.value)}
                {l.used === null ? (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {t("organizations.detail.limitsCapOnly")}
                  </span>
                ) : (
                  <span className="ml-2 text-xs text-muted-foreground">
                    {l.usedPeriod
                      ? t("organizations.detail.limitsUsedMonth", {
                          used: l.used,
                          period: l.usedPeriod,
                        })
                      : t("organizations.detail.limitsUsed", {
                          used: l.used,
                        })}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          {t("organizations.detail.usageNote")}
        </p>
      </section>

      <OrganizationActions
        orgId={orgId}
        overrideKeys={o.overrides.map((x) => x.key)}
      />
    </div>
  )
}
