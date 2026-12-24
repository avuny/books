import { useState } from "react"
import { Link } from "@tanstack/react-router"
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
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Switch } from "@workspace/ui/components/switch"

import {
  useFeatureAbilities,
  useFeatureActions,
  useFeatureData,
  type FeatureRefusal,
  type FeatureView,
} from "./feature-api"

/** Features whose switch-on needs an explicit confirmation naming the consequence (FEATURES-SPEC 6). */
const CONFIRM_ON = new Set(["feature.multi_warehouse"])

export function FeaturesPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("organization")
  const data = useFeatureData(orgId)
  const actions = useFeatureActions(orgId)
  const abilities = useFeatureAbilities(orgId)
  const [refusals, setRefusals] = useState<Record<string, FeatureRefusal>>({})
  const [confirming, setConfirming] = useState<string | null>(null)

  if (data.isLoading) return <Skeleton className="h-64 w-full" />
  if (data.isError)
    return <p className="text-destructive">{t("features.error")}</p>

  const change = async (feature: FeatureView, enabled: boolean) => {
    // The server would refuse this anyway; not sending it is what keeps a read-only caller from being
    // told a setting is theirs to change (#1630).
    if (!abilities.canUpdate) return
    setConfirming(null)
    const refusal = await actions.setEnabled(feature.key, enabled)
    setRefusals((prev) => {
      const next = { ...prev }
      if (refusal) next[feature.key] = refusal
      else delete next[feature.key]
      return next
    })
  }

  const onToggle = (feature: FeatureView, enabled: boolean) => {
    if (enabled && CONFIRM_ON.has(feature.key)) setConfirming(feature.key)
    else void change(feature, enabled)
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{t("features.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("features.intro")}</p>
      </div>

      {data.features.length === 0 && (
        <p className="text-muted-foreground">{t("features.empty")}</p>
      )}

      {data.features.map((feature) => (
        <FeatureCard
          key={feature.key}
          orgId={orgId}
          feature={feature}
          busy={actions.pending}
          canUpdate={abilities.canUpdate}
          readOnly={abilities.resolved && !abilities.canUpdate}
          refusal={refusals[feature.key]}
          confirming={confirming === feature.key}
          onToggle={(on) => onToggle(feature, on)}
          onConfirm={() => void change(feature, true)}
          onCancelConfirm={() => setConfirming(null)}
        />
      ))}
    </div>
  )
}

interface FeatureCardProps {
  orgId: string
  feature: FeatureView
  busy: boolean
  /** Whether this caller may write the switch at all (#1630). */
  canUpdate: boolean
  /** True once the caller's rights are known and do not include the write. */
  readOnly: boolean
  refusal: FeatureRefusal | undefined
  confirming: boolean
  onToggle: (enabled: boolean) => void
  onConfirm: () => void
  onCancelConfirm: () => void
}

function FeatureCard(p: FeatureCardProps) {
  const { t } = useTranslation("organization")
  const id = p.feature.key.replace("feature.", "")
  const name = t(`features.items.${id}.name` as never, {
    defaultValue: id.replaceAll("_", " "),
  })
  const description = t(`features.items.${id}.description` as never, {
    defaultValue: "",
  })
  const { state } = p.feature

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>{name}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {state === "locked" ? (
            <Badge variant="secondary">{t("features.state.locked")}</Badge>
          ) : state === "frozen" ? (
            <Badge variant="outline">{t("features.state.frozen")}</Badge>
          ) : (
            <Switch
              checked={state === "enabled"}
              disabled={p.busy || !p.canUpdate}
              aria-label={name}
              aria-describedby={
                p.readOnly ? `${p.feature.key}-read-only` : undefined
              }
              onCheckedChange={(on: boolean) => p.onToggle(on)}
            />
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {p.readOnly && (
          <p
            id={`${p.feature.key}-read-only`}
            className="text-muted-foreground"
          >
            {t("features.readOnlyHint")}
          </p>
        )}
        {state === "locked" && (
          <p className="text-muted-foreground">
            {t("features.lockedHint")}{" "}
            <Link
              to="/organization/$orgId/settings/billing"
              params={{ orgId: p.orgId }}
              className="underline"
            >
              {t("features.upgrade")}
            </Link>
          </p>
        )}
        {state === "frozen" && (
          <p className="text-muted-foreground">{t("features.frozenHint")}</p>
        )}
        {p.confirming && (
          <div className="flex flex-col gap-2 rounded-md border p-3">
            <p>
              {t(`features.items.${id}.confirm` as never, {
                defaultValue: t("features.confirmDefault"),
              })}
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={p.onConfirm}>
                {t("features.confirmYes")}
              </Button>
              <Button size="sm" variant="outline" onClick={p.onCancelConfirm}>
                {t("features.confirmNo")}
              </Button>
            </div>
          </div>
        )}
        {p.refusal && <Refusal refusal={p.refusal} />}
      </CardContent>
    </Card>
  )
}

function Refusal({ refusal }: { refusal: FeatureRefusal }) {
  const { t } = useTranslation("organization")
  return (
    <div role="alert" className="rounded-md border border-destructive/40 p-3">
      <p className="font-medium">
        {t(`features.refusal.${refusal.code}` as never, {
          defaultValue: t("features.refusal.default"),
        })}
      </p>
      <ul className="mt-1 list-disc ps-5 text-muted-foreground">
        {refusal.missing.map((m) => (
          <li key={m}>
            {t(`features.missing.${m}` as never, { defaultValue: m })}
          </li>
        ))}
        {refusal.blockers.map((b, i) => (
          <li key={`${b.code}-${i}`}>
            {t(`features.blocker.${b.code}` as never, {
              defaultValue: b.code,
              count: b.count ?? 0,
              reason: b.reason ?? "",
            })}
          </li>
        ))}
      </ul>
    </div>
  )
}
