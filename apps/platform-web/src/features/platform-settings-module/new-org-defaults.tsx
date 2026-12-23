import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { MODE_IDS } from "@avuny/contracts/modes"
import {
  NEW_ORG_TRIAL_DAYS_MAX,
  NEW_ORG_TRIAL_DAYS_MIN,
  type NewOrgDefaults,
} from "@avuny/contracts/entitlement"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"

import { FormColumn } from "@/components/form-column"
import { QueryError } from "@/components/query-status"
import { useCurrentAdmin } from "@/features/platform-auth-module"
import {
  getPlatformGetNewOrgDefaultsQueryKey,
  usePlatformGetNewOrgDefaults,
  usePlatformListPlans,
  usePlatformPutNewOrgDefaults,
} from "@/api"

/**
 * The defaults a new organization starts on (#1088): the plan, the trial length in days and the app
 * mode. Three fields in one document, saved together, because the creation path reads them as one
 * answer. The default app type is not here: no app type exists yet, and the architecture page
 * records that gap rather than this screen inventing a field for it.
 *
 * The bounds come from the contract, so the field stops where the API refuses instead of the save
 * failing on a number the screen allowed.
 */
export function NewOrgDefaultsSettings() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canUpdate = hasPermission("update:platform-settings")
  const [draft, setDraft] = useState<NewOrgDefaults | null>(null)
  const [error, setError] = useState<string | null>(null)

  const query = usePlatformGetNewOrgDefaults()
  const plansQuery = usePlatformListPlans()
  const save = usePlatformPutNewOrgDefaults({
    mutation: {
      onSuccess: () => {
        setDraft(null)
        setError(null)
        void queryClient.invalidateQueries({
          queryKey: getPlatformGetNewOrgDefaultsQueryKey(),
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

  // Fail closed: a save replaces the document, so a failed load must not look like defaults that a
  // save would then write over the real settings.
  if (query.isError) {
    return (
      <div className="space-y-3">
        <h1 className="text-lg font-semibold text-foreground">
          {t("settings.title")}
        </h1>
        <QueryError
          message={t("settings.loadFailed")}
          onRetry={() => void query.refetch()}
        />
      </div>
    )
  }

  const saved = query.data?.data
  const value: NewOrgDefaults = draft ?? {
    defaultPlanCode: saved?.defaultPlanCode ?? null,
    trialDays: saved?.trialDays ?? 0,
    defaultAppMode: saved?.defaultAppMode ?? null,
  }
  const plans = plansQuery.data?.data ?? []

  return (
    <FormColumn className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-lg font-semibold text-foreground">
          {t("settings.title")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("settings.intro")}</p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="space-y-1">
        <Label htmlFor="new-org-default-plan">{t("settings.plan")}</Label>
        <select
          id="new-org-default-plan"
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          disabled={!canUpdate}
          value={value.defaultPlanCode ?? ""}
          onChange={(event) =>
            setDraft({
              ...value,
              defaultPlanCode:
                event.target.value === "" ? null : event.target.value,
            })
          }
        >
          <option value="">{t("settings.none")}</option>
          {plans.map((plan) => (
            <option key={plan.code} value={plan.code}>
              {plan.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          {t("settings.planHint")}
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="new-org-default-trial">{t("settings.trialDays")}</Label>
        <Input
          id="new-org-default-trial"
          type="number"
          inputMode="numeric"
          min={NEW_ORG_TRIAL_DAYS_MIN}
          max={NEW_ORG_TRIAL_DAYS_MAX}
          disabled={!canUpdate}
          value={String(value.trialDays)}
          onChange={(event) =>
            setDraft({
              ...value,
              trialDays: Number(event.target.value),
            })
          }
        />
        <p className="text-xs text-muted-foreground">
          {t("settings.trialDaysHint", {
            min: NEW_ORG_TRIAL_DAYS_MIN,
            max: NEW_ORG_TRIAL_DAYS_MAX,
          })}
        </p>
      </div>

      <div className="space-y-1">
        <Label htmlFor="new-org-default-mode">{t("settings.appMode")}</Label>
        <select
          id="new-org-default-mode"
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          disabled={!canUpdate}
          value={value.defaultAppMode ?? ""}
          onChange={(event) =>
            setDraft({
              ...value,
              defaultAppMode:
                event.target.value === ""
                  ? null
                  : (event.target.value as NewOrgDefaults["defaultAppMode"]),
            })
          }
        >
          <option value="">{t("settings.none")}</option>
          {MODE_IDS.map((mode) => (
            <option key={mode} value={mode}>
              {mode}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">
          {t("settings.appModeHint")}
        </p>
      </div>

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!canUpdate || draft === null || save.isPending}
          onClick={() => save.mutate({ data: value })}
        >
          {save.isPending ? t("settings.saving") : t("settings.save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={draft === null || save.isPending}
          onClick={() => setDraft(null)}
        >
          {t("settings.discard")}
        </Button>
      </div>
    </FormColumn>
  )
}
