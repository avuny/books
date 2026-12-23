import { useTranslation } from "react-i18next"

/**
 * Shown in place of the role editor when the plan has no custom roles (#1956).
 *
 * The refusal used to arrive from the server at save, after the permission matrix had been filled
 * in. Saying it here costs nothing and discards no work. The wording names the plan, not a
 * validation failure: nothing the person typed was wrong.
 */
export function RolePlanUnavailable() {
  const { t } = useTranslation("role")

  return (
    <div
      role="status"
      className="space-y-2 rounded-md border border-border p-4"
    >
      <p className="font-medium text-foreground">
        {t("create.planUnavailable.title")}
      </p>
      <p className="text-sm text-muted-foreground">
        {t("create.planUnavailable.description")}
      </p>
    </div>
  )
}
