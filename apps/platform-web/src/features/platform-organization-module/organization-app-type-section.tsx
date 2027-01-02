import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

import { useAppTypes } from "../platform-app-type-module"
import { useCurrentAdmin } from "../platform-auth-module"

import {
  appTypeErrorKey,
  hasActiveAssignment,
  ORGANIZATION_APPLICATION_ASSIGN_PERMISSION,
  ORGANIZATION_APP_TYPE_PERMISSION,
  primaryAssignedApplicationId,
} from "./app-type-picker"
import { OrganizationAppType } from "./organization-app-type"
import {
  useAssignApplicationToOrganization,
  useBusinessApplications,
  useOrganizationAssignments,
  useRemoveApplicationFromOrganization,
  useSetOrganizationAppType,
  useSetOrganizationPrimaryApplication,
} from "./organization-app-type-api"

/**
 * The wired organisation app-type section (#1772): real app types,
 * applications and assignments, with the two mutations behind their
 * permissions. A failure here is stated in the section and never takes the
 * rest of the organisation record down with it.
 */
export function OrganizationAppTypeSection({
  orgId,
  appTypeId,
}: {
  orgId: string
  /** Organisation detail DTO field; null = not classified yet. */
  appTypeId: string | null
}) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const appTypesQuery = useAppTypes()
  const applicationsQuery = useBusinessApplications()
  const assignmentsQuery = useOrganizationAssignments(orgId)
  const setAppType = useSetOrganizationAppType(orgId)
  const assignApplication = useAssignApplicationToOrganization(orgId)
  const removeAssignment = useRemoveApplicationFromOrganization(orgId)
  const setPrimaryAssignment = useSetOrganizationPrimaryApplication(orgId)
  const [errorKey, setErrorKey] = useState<string | null>(null)

  const queries = [appTypesQuery, applicationsQuery, assignmentsQuery]
  if (queries.some((q) => q.isPending)) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-medium">
          {t("organizations.appType.title")}
        </h2>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          {t("shell.loading")}
        </div>
      </section>
    )
  }
  if (queries.some((q) => q.isError)) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-medium">
          {t("organizations.appType.title")}
        </h2>
        <Alert variant="destructive">
          <AlertDescription>
            {t("organizations.appType.loadFailed")}
          </AlertDescription>
        </Alert>
        <Button
          variant="outline"
          size="sm"
          onClick={() => queries.forEach((q) => void q.refetch())}
        >
          {t("organizations.appType.retry")}
        </Button>
      </section>
    )
  }

  const run = async (fn: () => Promise<unknown>) => {
    setErrorKey(null)
    try {
      await fn()
    } catch (e) {
      setErrorKey(appTypeErrorKey(parseApiError(e).code))
    }
  }

  return (
    <OrganizationAppType
      appTypeId={appTypeId}
      appTypes={appTypesQuery.appTypes}
      applications={applicationsQuery.applications}
      assignments={assignmentsQuery.assignments}
      assignedApplicationId={primaryAssignedApplicationId(
        assignmentsQuery.assignments
      )}
      hasApplicationAssignment={hasActiveAssignment(
        assignmentsQuery.assignments
      )}
      canSetAppType={hasPermission(ORGANIZATION_APP_TYPE_PERMISSION)}
      canAssignApplication={hasPermission(
        ORGANIZATION_APPLICATION_ASSIGN_PERMISSION
      )}
      saving={
        setAppType.isPending ||
        assignApplication.isPending ||
        removeAssignment.isPending ||
        setPrimaryAssignment.isPending
      }
      pendingAssignmentApplicationId={
        (removeAssignment.isPending ? removeAssignment.variables : null) ??
        (setPrimaryAssignment.isPending
          ? setPrimaryAssignment.variables
          : null) ??
        null
      }
      errorKey={errorKey}
      onSetAppType={(next) =>
        void run(() => setAppType.mutateAsync({ appTypeId: next }))
      }
      onAssignApplication={(applicationId) =>
        void run(() => assignApplication.mutateAsync(applicationId))
      }
      onRemoveAssignment={(applicationId) =>
        void run(() => removeAssignment.mutateAsync(applicationId))
      }
      onSetPrimaryAssignment={(applicationId) =>
        void run(() => setPrimaryAssignment.mutateAsync(applicationId))
      }
    />
  )
}
