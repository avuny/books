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
  type AppTypeOption,
  type ApplicationOption,
} from "./app-type-picker"

/**
 * Organisation record: its app type, and the business application picker
 * constrained by that type (#1772, slice 2b-3).
 *
 * Presentational by design while slices 2b-1/2b-2 land in parallel. Assumed
 * endpoint shapes (prep plan): `GET /platform-app-types` -> `{ items }` of
 * PlatformAppType; `PUT /platform-organizations/{orgId}/app-type` with
 * PlatformOrganizationAppType `{ appTypeId }`, refusing
 * ORGANIZATION_TYPE_CHANGE_UNDEFINED while an assignment exists; the
 * organisation detail DTO gains `appType` (nullable) and the business
 * application summary gains `appTypeId` (nullable). The caller wires those
 * generated hooks into the props below; refusals arrive via `errorKey`.
 */
export function OrganizationAppType({
  appType,
  appTypes,
  applications,
  assignedApplicationId,
  canUpdate,
  saving,
  errorKey,
  onSetAppType,
  onAssignApplication,
}: {
  /** The organisation's app type; null = not classified yet. */
  appType: AppTypeOption | null
  appTypes: readonly AppTypeOption[]
  applications: readonly ApplicationOption[]
  assignedApplicationId: string | null
  canUpdate: boolean
  saving: boolean
  /** Locale key for a server refusal, or null. */
  errorKey: string | null
  onSetAppType: (appTypeId: string | null) => void
  onAssignApplication: (applicationId: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const [nextTypeId, setNextTypeId] = useState<string>(appType?.id ?? "")
  const [nextApplicationId, setNextApplicationId] = useState("")

  const change = appTypeChangeState({
    currentAppTypeId: appType?.id ?? null,
    nextAppTypeId: nextTypeId === "" ? null : nextTypeId,
    hasApplicationAssignment: assignedApplicationId !== null,
    canUpdate,
  })
  const { offered, excluded } = partitionApplications(
    appType?.id ?? null,
    applications
  )
  const typeName = (id: string | null) =>
    appTypes.find((x) => x.id === id)?.name.en ?? null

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
          <Badge variant="secondary">{appType.name.en}</Badge>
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
            disabled={!canUpdate || saving}
            onChange={(e) => setNextTypeId(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("organizations.appType.notClassified")}
            </NativeSelectOption>
            {appTypes
              .filter((x) => x.isActive || x.id === appType?.id)
              .map((x) => (
                <NativeSelectOption key={x.id} value={x.id}>
                  {x.name.en}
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
            disabled={!canUpdate || saving || offered.length === 0}
            onChange={(e) => setNextApplicationId(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("organizations.appType.chooseApplication")}
            </NativeSelectOption>
            {offered.map((a) => (
              <NativeSelectOption key={a.id} value={a.id}>
                {a.label.en}
                {a.id === assignedApplicationId
                  ? ` (${t("organizations.appType.assignedSuffix")})`
                  : ""}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            disabled={!canUpdate || saving || nextApplicationId === ""}
            onClick={() => onAssignApplication(nextApplicationId)}
          >
            {t("organizations.appType.assign")}
          </Button>
        </div>
        {offered.length === 0 && (
          <p className="text-xs text-muted-foreground">
            {t("organizations.appType.noApplicationsForType", {
              type: appType?.name.en ?? "",
            })}
          </p>
        )}
        {excluded.length > 0 && (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {excluded.map(({ application, reason }) => (
              <li key={application.id}>
                {reason === "otherType"
                  ? t("organizations.appType.excludedOtherType", {
                      application: application.label.en,
                      type: typeName(application.appTypeId) ?? "",
                      organizationType: appType?.name.en ?? "",
                    })
                  : t("organizations.appType.excludedUnclassified", {
                      application: application.label.en,
                    })}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
