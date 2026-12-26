import { useMemo } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { groupStatementsByResource, usePermissionLabels } from "../lib"
import { useRole } from "../role-api"
import { RolePermissionsSummary } from "../details/role-permissions-summary"

/**
 * An existing custom role on a plan without `customRoles` (#1959).
 *
 * The update dialog used to draw the full permission matrix and let it be edited, then answer at
 * save with `ROLE_FEATURE_NOT_AVAILABLE`, discarding every tick. The statements are still worth
 * showing — someone has to be able to see what the role holds — so this renders them read-only and
 * says why nothing can be changed. Deleting is still allowed on such a plan, so the copy names it
 * rather than leaving the person to discover that the one action left is the destructive one.
 */
export function RoleLockedView({
  orgId,
  roleId,
}: {
  orgId: string
  roleId: string
}) {
  const { t } = useTranslation("role")
  const { role, isLoading, error } = useRole(orgId, roleId)
  const { getResourceLabel, getActionLabel, getEffectLabel } =
    usePermissionLabels()

  const groups = useMemo(
    () => groupStatementsByResource(role?.permissions ?? []),
    [role?.permissions]
  )

  return (
    <div className="space-y-4">
      <div
        role="status"
        className="space-y-2 rounded-md border border-border p-4"
      >
        <p className="font-medium text-foreground">
          {t("update.planLocked.title")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("update.planLocked.description")}
        </p>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-medium text-foreground">
          {t("details.permissionsTitle")}
        </h3>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">
            {t("update.planLocked.loading")}
          </p>
        ) : error ? (
          // A failed read must not look like a role with nothing in it.
          <p role="alert" className="text-sm text-destructive">
            {parseApiError(error).message || t("update.planLocked.loadFailed")}
          </p>
        ) : (
          <RolePermissionsSummary
            groups={groups}
            copy={{
              empty: t("details.emptyPermissions"),
              denyLabel: getEffectLabel("deny"),
            }}
            getResourceLabel={getResourceLabel}
            getActionLabel={getActionLabel}
          />
        )}
      </section>
    </div>
  )
}
