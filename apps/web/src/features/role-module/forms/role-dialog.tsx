import { useTranslation } from "react-i18next"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { useRolePlan } from "../lib"
import { CreateRole } from "./create-role"
import { RoleLockedView } from "./role-locked-view"
import { RolePlanUnavailable } from "./role-plan-unavailable"
import { UpdateRole } from "./update-role"

type RoleDialogProps = {
  orgId: string
  /** With a roleId the dialog edits that role; without one it creates a role. */
  roleId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Controlled modal around the create / update forms. The list uses it directly
 * for the row menu's "Edit" item, because a menu item cannot own a dialog.
 */
export function RoleDialog({
  orgId,
  roleId,
  open,
  onOpenChange,
}: RoleDialogProps) {
  const { t } = useTranslation("role")
  const mode = roleId ? "update" : "create"
  const close = () => onOpenChange(false)
  // The plan's entitlement is read before either editor renders: #1956 for the create branch, #1959
  // for the update branch, which shows the role read-only instead of an editable matrix.
  const plan = useRolePlan(orgId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        {/* The form's own heading is visible; this one names the dialog for screen readers. */}
        <DialogHeader className="sr-only">
          <DialogTitle>{t(`${mode}.title`)}</DialogTitle>
          <DialogDescription>{t(`${mode}.description`)}</DialogDescription>
        </DialogHeader>

        {roleId ? (
          // Both branches wait for the plan answer rather than drawing an editor that the answer
          // may immediately replace (#1975 review, agent-014 + agent-022).
          plan.pending ? null : plan.known && !plan.allowed ? (
            <RoleLockedView orgId={orgId} roleId={roleId} />
          ) : (
            <UpdateRole
              key={roleId}
              orgId={orgId}
              roleId={roleId}
              onSuccess={close}
            />
          )
        ) : plan.pending ? null : plan.known && !plan.allowed ? (
          // Nothing to fill in: the plan has no custom roles, and the server would refuse the save.
          <RolePlanUnavailable />
        ) : (
          <CreateRole orgId={orgId} onSuccess={close} />
        )}
      </DialogContent>
    </Dialog>
  )
}
