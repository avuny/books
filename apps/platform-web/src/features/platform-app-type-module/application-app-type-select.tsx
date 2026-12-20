import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import { useAppTypes, useSetApplicationAppType } from "./app-type-api"

// Composition only: strings + API behavior. Shows which app type a business
// application belongs to and, with permission, lets an admin change it. Null
// means "not classified yet", never "no type" (#1772). Inactive types stay
// selectable only when already chosen, so an existing assignment is visible
// but a deactivated type cannot be newly picked.
export function ApplicationAppTypeSelect({
  applicationId,
  label,
  description,
  icon,
  appTypeId,
  canEdit,
  onChanged,
}: {
  applicationId: string
  // Current summary fields, sent unchanged: appTypeId rides the application
  // update payload (PATCH), there is no separate app-type endpoint.
  label: { en: string; ar: string }
  description: { en: string; ar: string }
  icon: string
  appTypeId: string | null
  /** update:platform-business-application */
  canEdit: boolean
  onChanged?: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const { appTypes, isPending } = useAppTypes()
  const setAppType = useSetApplicationAppType()
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const value = selected ?? appTypeId ?? ""
  const dirty = selected !== null && selected !== (appTypeId ?? "")
  const current = appTypes.find((a) => a.id === appTypeId)

  const onSave = async () => {
    setError(null)
    try {
      await setAppType.mutateAsync({
        applicationId,
        label,
        description,
        icon,
        appTypeId: value === "" ? null : value,
      })
      setSelected(null)
      onChanged?.()
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <section className="space-y-2" aria-labelledby="ba-app-type-title">
      <h2
        id="ba-app-type-title"
        className="text-base font-semibold text-foreground"
      >
        {t("appTypes.application.title")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {current
          ? t("appTypes.application.current", { name: current.name.en })
          : t("appTypes.application.notClassified")}
      </p>
      {canEdit && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="ba-app-type-select">
              {t("appTypes.application.selectLabel")}
            </Label>
            <NativeSelect
              id="ba-app-type-select"
              value={value}
              disabled={isPending}
              onChange={(e) => setSelected(e.target.value)}
            >
              <NativeSelectOption value="">
                {t("appTypes.application.notClassifiedOption")}
              </NativeSelectOption>
              {appTypes
                .filter((a) => a.isActive || a.id === appTypeId)
                .map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {a.isActive
                      ? a.name.en
                      : t("appTypes.application.inactiveOption", {
                          name: a.name.en,
                        })}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
          </div>
          <Button
            disabled={!dirty}
            loading={setAppType.isPending}
            onClick={onSave}
          >
            {t("appTypes.application.save")}
          </Button>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {t("appTypes.application.hint")}
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </section>
  )
}
