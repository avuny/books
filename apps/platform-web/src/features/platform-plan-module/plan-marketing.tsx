import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { parseApiError } from "@workspace/ui/lib/api-error"
import {
  PLAN_MARKETING_BULLETS_MAX,
  PLAN_MARKETING_DEFAULTS,
  type PlanMarketing as PlanMarketingValue,
} from "@avuny/contracts/platform-admin"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { QueryError } from "@/components/query-status"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import {
  getPlatformGetPlanMarketingQueryKey,
  usePlatformGetPlanMarketing,
  usePlatformPutPlanMarketing,
} from "@/api"

/**
 * The marketing side of a plan (A8-02, landing spec 3.2): what the pricing section says about it
 * beyond the price. Saves to the plan's draft version, so the published text stays as published.
 */
export function PlanMarketing({
  planId,
  canEdit,
}: {
  planId: string
  canEdit: boolean
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const query = usePlatformGetPlanMarketing(planId)
  const [draft, setDraft] = useState<PlanMarketingValue | null>(null)
  const [error, setError] = useState<string | null>(null)

  const saved = query.data?.data?.marketing
  const version = query.data?.data?.version

  const save = usePlatformPutPlanMarketing({
    mutation: {
      onSuccess: () => {
        setDraft(null)
        void queryClient.invalidateQueries({
          queryKey: getPlatformGetPlanMarketingQueryKey(planId),
        })
      },
      onError: (cause) =>
        setError(parseApiError(cause).message ?? "Request failed"),
    },
  })

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }
  if (query.isError) {
    return (
      <QueryError
        message={t("plans.marketing.loadFailed")}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const value = draft ?? saved ?? { ...PLAN_MARKETING_DEFAULTS }
  const set = (patch: Partial<PlanMarketingValue>) =>
    setDraft({ ...value, ...patch })
  const dirty = draft !== null
  const atBulletCap = value.bullets.length >= PLAN_MARKETING_BULLETS_MAX

  return (
    <section className="space-y-3 rounded-md border border-border p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium text-foreground">
          {t("plans.marketing.title")}
        </h2>
        {version !== undefined ? (
          <span className="text-xs text-muted-foreground">
            {t("plans.marketing.onVersion", { version })}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("plans.marketing.help")}
      </p>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <LocalizedField
        label={t("plans.marketing.tagline")}
        value={value.tagline}
        disabled={!canEdit}
        onChange={(tagline) => set({ tagline })}
      />
      <LocalizedField
        label={t("plans.marketing.badge")}
        value={value.badge}
        disabled={!canEdit}
        onChange={(badge) => set({ badge })}
      />
      <LocalizedField
        label={t("plans.marketing.ctaLabel")}
        value={value.ctaLabel}
        disabled={!canEdit}
        onChange={(ctaLabel) => set({ ctaLabel })}
      />

      <div className="space-y-1">
        <Label className="text-xs">{t("plans.marketing.ctaTarget")}</Label>
        <Input
          value={value.ctaTarget ?? ""}
          disabled={!canEdit}
          placeholder="/sign-up"
          onChange={(event) => set({ ctaTarget: event.target.value || null })}
        />
        <p className="text-xs text-muted-foreground">
          {t("plans.marketing.ctaTargetHelp")}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="plan-marketing-highlight"
          checked={value.isHighlighted}
          disabled={!canEdit}
          onCheckedChange={(checked) =>
            set({ isHighlighted: checked === true })
          }
        />
        <Label htmlFor="plan-marketing-highlight" className="text-xs">
          {t("plans.marketing.highlight")}
        </Label>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs">{t("plans.marketing.bullets")}</Label>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!canEdit || atBulletCap}
            onClick={() => set({ bullets: [...value.bullets, ""] })}
          >
            <Plus className="size-4" />
            {t("plans.marketing.addBullet")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("plans.marketing.bulletsHelp")}
        </p>
        {value.bullets.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t("plans.marketing.noBullets")}
          </p>
        ) : null}
        {value.bullets.map((bullet, index) => (
          <div key={index} className="flex items-center gap-1">
            <Input
              value={bullet}
              disabled={!canEdit}
              placeholder="module.inventory"
              onChange={(event) =>
                set({
                  bullets: value.bullets.map((item, i) =>
                    i === index ? event.target.value : item
                  ),
                })
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit || index === 0}
              aria-label={t("plans.marketing.moveUp")}
              onClick={() =>
                set({ bullets: moveBullet(value.bullets, index, index - 1) })
              }
            >
              <ArrowUp className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit || index === value.bullets.length - 1}
              aria-label={t("plans.marketing.moveDown")}
              onClick={() =>
                set({ bullets: moveBullet(value.bullets, index, index + 1) })
              }
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!canEdit}
              aria-label={t("plans.marketing.removeBullet")}
              onClick={() =>
                set({
                  bullets: value.bullets.filter((_, i) => i !== index),
                })
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!canEdit || !dirty || save.isPending}
          onClick={() =>
            save.mutate({
              planId,
              data: {
                ...value,
                // An empty row is a placeholder the admin has not filled yet, not a catalog key.
                bullets: value.bullets
                  .map((bullet) => bullet.trim())
                  .filter((bullet) => bullet.length > 0),
              },
            })
          }
        >
          {save.isPending
            ? t("plans.marketing.saving")
            : t("plans.marketing.save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={!dirty || save.isPending}
          onClick={() => {
            setError(null)
            setDraft(null)
          }}
        >
          {t("plans.marketing.discard")}
        </Button>
      </div>
    </section>
  )
}

/** Order is array position, so a reorder is one splice and nothing to renumber. */
function moveBullet(items: readonly string[], from: number, to: number) {
  const next = [...items]
  const moved = next[from]
  if (moved === undefined || to < 0 || to >= next.length) return next
  next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

function LocalizedField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: { en?: string; ar?: string }
  disabled: boolean
  onChange: (next: { en?: string; ar?: string }) => void
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs">{label}</Label>
      <div className="grid grid-cols-2 gap-2">
        <Input
          placeholder="en"
          value={value.en ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, en: event.target.value })}
        />
        <Input
          placeholder="ar"
          dir="rtl"
          value={value.ar ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, ar: event.target.value })}
        />
      </div>
    </div>
  )
}
