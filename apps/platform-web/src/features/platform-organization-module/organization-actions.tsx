import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import {
  getPlatformGetOrganizationQueryKey,
  getPlatformListOrganizationsQueryKey,
  usePlatformAssignPlan,
  usePlatformExtendTrial,
  usePlatformListPlans,
  usePlatformRemoveOverride,
  usePlatformSetOverride,
  usePlatformSuspendOrganization,
  usePlatformUnsuspendOrganization,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

const parseValue = (raw: string): boolean | number | string => {
  const v = raw.trim()
  if (v === "true") return true
  if (v === "false") return false
  if (/^-?\d+$/.test(v)) return Number(v)
  return v
}

/**
 * Back office actions on one organization: assign plan, extend trial, overrides, suspend (A4-02).
 * Each block shows only when the signed-in admin holds its key (PA-R7: the server is the authority).
 */
export function OrganizationActions({
  orgId,
  status,
  overrideKeys,
}: {
  orgId: string
  status: string
  overrideKeys: string[]
}) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const plansQuery = usePlatformListPlans()
  const assign = usePlatformAssignPlan()
  const extend = usePlatformExtendTrial()
  const setOverride = usePlatformSetOverride()
  const removeOverride = usePlatformRemoveOverride()
  const suspendOrg = usePlatformSuspendOrganization()
  const unsuspendOrg = usePlatformUnsuspendOrganization()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [planId, setPlanId] = useState("")
  const [planReason, setPlanReason] = useState("")
  const [days, setDays] = useState("7")
  const [trialReason, setTrialReason] = useState("")
  const [key, setKey] = useState("")
  const [value, setValue] = useState("true")
  const [expires, setExpires] = useState("")
  const [overrideReason, setOverrideReason] = useState("")
  const [removeKey, setRemoveKey] = useState("")
  const [removeReason, setRemoveReason] = useState("")
  const [suspendReason, setSuspendReason] = useState("")

  const canAssign = hasPermission("assign_plan:platform-organization")
  const canExtend = hasPermission("extend_trial:platform-organization")
  const canOverride = hasPermission("override:platform-organization")
  const canSuspend = hasPermission("suspend:platform-organization")
  if (!canAssign && !canExtend && !canOverride && !canSuspend) return null

  const suspended = status === "suspended"
  const closed = status === "closed"

  const plans = plansQuery.data?.data ?? []
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setError(null)
    setMessage(null)
    try {
      await fn()
      setMessage(done)
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getPlatformGetOrganizationQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getPlatformListOrganizationsQueryKey(),
        }),
      ])
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <section className="space-y-4 rounded-md border p-4">
      <h2 className="text-sm font-medium">
        {t("organizations.actions.title")}
      </h2>
      <p className="text-xs text-muted-foreground">
        {t("organizations.actions.note")}
      </p>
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

      {canSuspend && !closed && (
        <div className="max-w-md space-y-2">
          <Label>{t("organizations.actions.suspend")}</Label>
          <p className="text-xs text-muted-foreground">
            {t("organizations.actions.suspendNote")}
          </p>
          <Input
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder={t("organizations.actions.reason")}
          />
          <Button
            size="sm"
            variant={suspended ? "outline" : "destructive"}
            disabled={
              !suspendReason.trim() ||
              suspendOrg.isPending ||
              unsuspendOrg.isPending
            }
            onClick={() =>
              run(
                () =>
                  suspended
                    ? unsuspendOrg.mutateAsync({
                        orgId,
                        data: { reason: suspendReason },
                      })
                    : suspendOrg.mutateAsync({
                        orgId,
                        data: { reason: suspendReason },
                      }),
                suspended
                  ? t("organizations.actions.unsuspended")
                  : t("organizations.actions.suspended")
              ).then(() => setSuspendReason(""))
            }
          >
            {suspended
              ? t("organizations.actions.unsuspend")
              : t("organizations.actions.suspend")}
          </Button>
        </div>
      )}

      {canAssign && (
        <div className="max-w-md space-y-2">
          <Label>{t("organizations.actions.assignPlan")}</Label>
          <NativeSelect
            value={planId}
            onChange={(e) => setPlanId(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("organizations.actions.choosePlan")}
            </NativeSelectOption>
            {plans.map((p) => (
              <NativeSelectOption key={p.id} value={p.id}>
                {p.name} ({p.code})
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            value={planReason}
            onChange={(e) => setPlanReason(e.target.value)}
            placeholder={t("organizations.actions.reason")}
          />
          <Button
            size="sm"
            disabled={!planId || !planReason.trim() || assign.isPending}
            onClick={() =>
              run(
                () =>
                  assign.mutateAsync({
                    orgId,
                    data: { planId, reason: planReason },
                  }),
                t("organizations.actions.planAssigned")
              ).then(() => setPlanReason(""))
            }
          >
            {t("organizations.actions.assignPlan")}
          </Button>
        </div>
      )}

      {canExtend && (
        <div className="max-w-md space-y-2">
          <Label>{t("organizations.actions.extendTrial")}</Label>
          <Input
            type="number"
            min={1}
            max={90}
            value={days}
            onChange={(e) => setDays(e.target.value)}
          />
          <Input
            value={trialReason}
            onChange={(e) => setTrialReason(e.target.value)}
            placeholder={t("organizations.actions.reason")}
          />
          <Button
            size="sm"
            disabled={!trialReason.trim() || !Number(days) || extend.isPending}
            onClick={() =>
              run(
                () =>
                  extend.mutateAsync({
                    orgId,
                    data: { days: Number(days), reason: trialReason },
                  }),
                t("organizations.actions.trialExtended")
              ).then(() => setTrialReason(""))
            }
          >
            {t("organizations.actions.extendTrial")}
          </Button>
        </div>
      )}

      {canOverride && (
        <div className="max-w-md space-y-2">
          <Label>{t("organizations.actions.setOverride")}</Label>
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="module.sales, limit.members"
          />
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="true, 25, enterprise"
          />
          <Input
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
          <Input
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder={t("organizations.actions.reason")}
          />
          <Button
            size="sm"
            disabled={
              !key.trim() || !overrideReason.trim() || setOverride.isPending
            }
            onClick={() =>
              run(
                () =>
                  setOverride.mutateAsync({
                    orgId,
                    data: {
                      key: key.trim(),
                      value: parseValue(value),
                      reason: overrideReason,
                      expiresAt: expires
                        ? new Date(`${expires}T23:59:59Z`).toISOString()
                        : null,
                    },
                  }),
                t("organizations.actions.overrideSet")
              ).then(() => setOverrideReason(""))
            }
          >
            {t("organizations.actions.setOverride")}
          </Button>

          {overrideKeys.length > 0 && (
            <div className="space-y-2 pt-2">
              <Label>{t("organizations.actions.removeOverride")}</Label>
              <NativeSelect
                value={removeKey}
                onChange={(e) => setRemoveKey(e.target.value)}
              >
                <NativeSelectOption value="">
                  {t("organizations.actions.chooseOverride")}
                </NativeSelectOption>
                {overrideKeys.map((k) => (
                  <NativeSelectOption key={k} value={k}>
                    {k}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Input
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                placeholder={t("organizations.actions.reason")}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={
                  !removeKey || !removeReason.trim() || removeOverride.isPending
                }
                onClick={() =>
                  run(
                    () =>
                      removeOverride.mutateAsync({
                        orgId,
                        data: { key: removeKey, reason: removeReason },
                      }),
                    t("organizations.actions.overrideRemoved")
                  ).then(() => {
                    setRemoveKey("")
                    setRemoveReason("")
                  })
                }
              >
                {t("organizations.actions.removeOverride")}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
