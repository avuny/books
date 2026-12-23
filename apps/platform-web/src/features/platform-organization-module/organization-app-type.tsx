import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import {
  appTypeChangeState,
  partitionApplications,
  resolvedAppTypeName,
  resolvedApplicationLabel,
  type AppTypeOption,
  type ApplicationOption,
} from "./app-type-picker"

/**
 * Organisation record: its app type, and the business application picker
 * constrained by that type (#1772, slice 2b-3).
 *
 * Presentational: OrganizationAppTypeSection wires the hooks into the
 * props below and refusals arrive via `errorKey`. Shapes as built in slice 2b-1
 * (platform-server): `GET /platform-app-types` -> `{ data: { items } }` of
 * PlatformAppType (incl. applicationCount); the organisation detail DTO
 * exposes `appTypeId` (nullable), not an appType object, so the current type
 * is resolved from `appTypes` here; `PUT /platform-organizations/{orgId}/
 * app-type` with `{ appTypeId }` under permission
 * `update:platform-app-type`, refusing ORGANIZATION_TYPE_CHANGE_UNDEFINED
 * while an assignment exists; the business application summary exposes
 * `appTypeId` (nullable), and assigning one is
 * `PUT /platform-organizations/{orgId}/business-applications/{applicationId}`
 * under `update:platform-business-application`.
 */
export function OrganizationAppType({
  appTypeId,
  appTypes,
  applications,
  assignedApplicationId,
  hasApplicationAssignment,
  canSetAppType,
  canAssignApplication,
  saving,
  errorKey,
  onSetAppType,
  onAssignApplication,
}: {
  /** Organisation detail DTO field; null = not classified yet. */
  appTypeId: string | null
  appTypes: readonly AppTypeOption[]
  applications: readonly ApplicationOption[]
  assignedApplicationId: string | null
  /** Any active assignment, not just the primary: the type-change guard. */
  hasApplicationAssignment?: boolean
  /** Caller: hasPermission("update:platform-app-type") — the org type setter. */
  canSetAppType: boolean
  /** Caller: hasPermission("update:platform-business-application"). */
  canAssignApplication: boolean
  saving: boolean
  /** Locale key for a server refusal, or null. */
  errorKey: string | null
  onSetAppType: (appTypeId: string | null) => void
  onAssignApplication: (applicationId: string) => void
}) {
  const { t, i18n } = useTranslation("platform-admin")
  const locale = i18n.resolvedLanguage ?? i18n.language ?? "en"
  const [nextTypeId, setNextTypeId] = useState<string>(appTypeId ?? "")
  // The record refetches after a save; the select must follow the saved type
  // rather than keep offering the value it was first mounted with.
  const [seenAppTypeId, setSeenAppTypeId] = useState(appTypeId)
  if (seenAppTypeId !== appTypeId) {
    setSeenAppTypeId(appTypeId)
    setNextTypeId(appTypeId ?? "")
  }
  const appType = appTypes.find((x) => x.id === appTypeId) ?? null
  const [nextApplicationId, setNextApplicationId] = useState("")

  const change = appTypeChangeState({
    currentAppTypeId: appTypeId,
    nextAppTypeId: nextTypeId === "" ? null : nextTypeId,
    hasApplicationAssignment:
      hasApplicationAssignment ?? assignedApplicationId !== null,
    canUpdate: canSetAppType,
  })
  const { offered, excluded } = partitionApplications(appTypeId, applications)
  const typeName = (id: string | null) => {
    const found = appTypes.find((x) => x.id === id)
    return found ? resolvedAppTypeName(found, locale) : null
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">
        {t("organizations.appType.title")}
      </h2>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">
          {t("organizations.appType.current")}
        </span>
        {appType ? (
          <Badge variant="secondary">{resolvedAppTypeName(appType, locale)}</Badge>
        ) : (
          <span>{t("organizations.appType.notClassified")}</span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("organizations.appType.note")}
      </p>

      {errorKey && (
        <Alert variant="destructive">
          <AlertDescription>{t(errorKey as never)}</AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="org-app-type">
            {t("organizations.appType.setType")}
          </Label>
          <NativeSelect
            id="org-app-type"
            value={nextTypeId}
            disabled={!canSetAppType || saving}
            onChange={(e) => setNextTypeId(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("organizations.appType.notClassified")}
            </NativeSelectOption>
            {appTypes
              .filter((x) => x.isActive || x.id === appTypeId)
              .map((x) => (
                <NativeSelectOption key={x.id} value={x.id}>
                  {resolvedAppTypeName(x, locale)}
                  {x.isActive
                    ? ""
                    : ` (${t("organizations.appType.inactiveSuffix")})`}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        </div>
        <Button
          disabled={!change.allowed || saving}
          onClick={() => onSetAppType(nextTypeId === "" ? null : nextTypeId)}
        >
          {t("organizations.appType.saveType")}
        </Button>
      </div>
      {!change.allowed && change.reasonKey && (
        <p className="text-xs text-muted-foreground">
          {t(change.reasonKey as never)}
        </p>
      )}

      <div className="space-y-1">
        <Label htmlFor="org-business-application">
          {t("organizations.appType.assignApplication")}
        </Label>
        <div className="flex flex-wrap items-end gap-2">
          <NativeSelect
            id="org-business-application"
            value={nextApplicationId}
            disabled={!canAssignApplication || saving || offered.length === 0}
            onChange={(e) => setNextApplicationId(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("organizations.appType.chooseApplication")}
            </NativeSelectOption>
            {offered.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {resolvedApplicationLabel(a, locale)}
                {a.id === assignedApplicationId
                  ? ` (${t("organizations.appType.assignedSuffix")})`
                  : ""}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            disabled={
              !canAssignApplication || saving || nextApplicationId === ""
            }
            onClick={() => onAssignApplication(nextApplicationId)}
          >
            {t("organizations.appType.assign")}
          </Button>
        </div>
        {offered.length === 0 && (
          <p className="text-xs text-muted-foreground">
            {t("organizations.appType.noApplicationsForType", {
              type: appType ? resolvedAppTypeName(appType, locale) : "",
            })}
          </p>
        )}
        {excluded.length > 0 && (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {excluded.map(({ application, reason }) => (
              <li key={application.id}>
                {reason === "otherType"
                  ? t("organizations.appType.excludedOtherType", {
                      application: resolvedApplicationLabel(application, locale),
                      type: typeName(application.appTypeId) ?? "",
                      organizationType: appType ? resolvedAppTypeName(appType, locale) : "",
                    })
                  : t("organizations.appType.excludedUnclassified", {
                      application: resolvedApplicationLabel(application, locale),
                    })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
