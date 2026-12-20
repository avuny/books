import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import {
  useAssignableRoles,
  useMemberRoleIds,
  useSetMemberRolesMutation,
} from "../organization-user-api"
import type { OrganizationUserDto } from "../types"
import { MemberRolesForm } from "./member-roles-form"
import { useMemberRolesFormCopy } from "./use-member-form-copy"

type MemberRolesDialogProps = {
  orgId: string
  /** The member whose roles are being changed; null keeps the dialog closed. */
  member: OrganizationUserDto | null
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

// Composition only: strings + API behavior wired into the pure form. The form
// mounts only once both reads land, so it never starts from a guessed set and
// a save can never silently clear roles the dialog failed to load.
export function MemberRolesDialog({
  orgId,
  member,
  onOpenChange,
  onSuccess,
}: MemberRolesDialogProps) {
  const { t } = useTranslation("organization-user")
  const [serverError, setServerError] = useState<string | null>(null)

  const assignable = useAssignableRoles(orgId, member !== null)
  const current = useMemberRoleIds(orgId, member?.id ?? null)
  const setRolesMutation = useSetMemberRolesMutation(orgId)
  const copy = useMemberRolesFormCopy()

  const handleSubmit = async (roleIds: string[]) => {
    if (!member) return
    setServerError(null)
    try {
      await setRolesMutation.mutateAsync({
        orgId,
        memberId: member.id,
        data: { roleIds },
      })
      onSuccess?.()
    } catch (e) {
      setServerError(parseApiError(e).message || null)
    }
  }

  const loadError = assignable.error ?? current.error
  const isLoading = assignable.isLoading || current.isLoading

  return (
    <Dialog
      open={member !== null}
      onOpenChange={(open) => {
        if (!open) setServerError(null)
        onOpenChange(open)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("roles.title")}</DialogTitle>
          <DialogDescription>
            {t("roles.description", { name: member?.username })}
          </DialogDescription>
        </DialogHeader>

        {member && loadError ? (
          <ApiErrorState
            error={loadError}
            onRetry={() => {
              void assignable.refetch()
              void current.refetch()
            }}
            testId="member-roles-error"
          />
        ) : member && isLoading ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : member ? (
          <MemberRolesForm
            key={`${member.id}:${current.roleIds.join(",")}`}
            copy={copy}
            roles={assignable.roles}
            currentRoleIds={current.roleIds}
            onSubmit={handleSubmit}
            isPending={setRolesMutation.isPending}
            errorMessage={serverError}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
