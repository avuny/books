import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  isModulePresentable,
  type ProductModuleKey,
} from "@avuny/contracts/modules"

import { Badge } from "@workspace/ui/components/badge"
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
  useModuleAbilities,
  useModuleActions,
  useModuleData,
  type ModuleRefusal,
  type ModuleView,
  type PlanEnded,
} from "./module-api"

export function ModulesPage({ orgId }: { orgId: string }) {
  const { t } = useTranslation("organization")
  const data = useModuleData(orgId)
  const actions = useModuleActions(orgId)
  const abilities = useModuleAbilities(orgId)
  const [refusals, setRefusals] = useState<Record<string, ModuleRefusal>>({})

  if (data.isLoading) return <Skeleton className="h-64 w-full" />
  if (data.isError)
    return <p className="text-destructive">{t("modules.error")}</p>

  // Core is always on and never switchable, so it is not a row here. A product module with no
  // shipped module behind it is not a row either (#1556): `assembly`, `hr_payroll` and `hr_extras`
  // carry only planned modules today, so a switch here would promise a feature that does not exist,
  // and a "locked" badge would claim a plan gate over one. The list itself stays complete on the
  // wire - dependency handling needs every module, including the ones with no screen yet, which is
  // how a switch-off names the dependent to turn off first.
  const rows = data.modules.filter(
    (m) => m.switchable && isModulePresentable(m.key as ProductModuleKey)
  )

  const change = async (module: ModuleView, enabled: boolean) => {
    // The server would refuse this anyway; not sending it is what keeps a read-only caller from being
    // told a setting is theirs to change (#1630).
    if (!abilities.canUpdate) return
    const refusal = await actions.setEnabled(module.key, enabled)
    setRefusals((prev) => {
      const next = { ...prev }
      if (refusal) next[module.key] = refusal
      else delete next[module.key]
      return next
    })
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">{t("modules.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t(
            data.planEnded === "trial"
              ? "modules.introTrialEnded"
              : data.planEnded === "plan"
                ? "modules.introPlanEnded"
                : "modules.intro"
          )}
        </p>
      </div>

      {rows.map((module) => (
        <ModuleCard
          key={module.key}
          module={module}
          busy={actions.pending}
          canUpdate={abilities.canUpdate}
          readOnly={abilities.resolved && !abilities.canUpdate}
          planEnded={data.planEnded}
          refusal={refusals[module.key]}
          onToggle={(on) => void change(module, on)}
        />
      ))}
    </div>
  )
}

function ModuleCard({
  module,
  planEnded,
  busy,
  canUpdate,
  readOnly,
  refusal,
  onToggle,
}: {
  module: ModuleView
  /** Set when the subscription is over: locked copy names the ending, not the free plan (#1995). */
  planEnded: PlanEnded
  busy: boolean
  /** Whether this caller may write the switch at all (#1630). */
  canUpdate: boolean
  /** True once the caller's rights are known and do not include the write. */
  readOnly: boolean
  refusal: ModuleRefusal | undefined
  onToggle: (enabled: boolean) => void
}) {
  const { t } = useTranslation("organization")
  const name = t(`modules.items.${module.key}.name` as never, {
    defaultValue: module.key.replaceAll("_", " "),
  })
  const description = t(`modules.items.${module.key}.description` as never, {
    defaultValue: "",
  })
  const locked = module.state === "locked" || !module.entitled
  const blocked =
    module.state === "blocked_by_dependency" ||
    refusal?.code === "MODULE_BLOCKED_BY_DEPENDENCY"

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <CardTitle>{name}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {locked ? (
            <Badge variant="secondary">{t("modules.state.locked")}</Badge>
          ) : (
            <Switch
              checked={module.state === "enabled"}
              disabled={busy || !canUpdate}
              aria-label={name}
              aria-describedby={
                readOnly ? `${module.key}-read-only` : undefined
              }
              onCheckedChange={onToggle}
            />
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm text-muted-foreground">
        {readOnly ? (
          <p id={`${module.key}-read-only`}>{t("modules.readOnlyHint")}</p>
        ) : null}
        {locked ? (
          <p>
            {t(
              planEnded === "trial"
                ? "modules.trialEndedHint"
                : planEnded === "plan"
                  ? "modules.planEndedHint"
                  : "modules.lockedHint"
            )}
          </p>
        ) : null}
        {blocked ? (
          <p>
            {t("modules.blockedBy", {
              module:
                (refusal?.module ?? module.dependsOn.join(", ")) || "core",
            })}
          </p>
        ) : null}
        {refusal?.blockers?.length ? (
          <div role="alert" className="flex flex-col gap-1">
            {/* The blocker says why; a generic line above it would only repeat that it refused.
                The heading does not name the module: its label is the catalog key until the label
                decision lands, so a sentence starting with it would read "inventory cannot...". */}
            <p>{t("modules.inUseHeading")}</p>
            <ul className="list-disc ps-5">
              {refusal.blockers.map((blocker) => (
                <li key={blocker.code}>
                  {t(`modules.blocker.${blocker.code}` as never, {
                    defaultValue: blocker.message,
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : refusal && !blocked ? (
          <p>{t("modules.refused")}</p>
        ) : null}
      </CardContent>
    </Card>
  )
}
