import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useValidationMessages } from "@/features/lib/forms/use-validation-messages"
import type { RoleDto } from "@avuny/contracts"

import { useCreateOption } from "@workspace/ui/blocks/form"
import { parseApiError } from "@workspace/ui/lib/api-error"

// Stand-in for your role create UI. It only needs open / onOpenChange / onSuccess(role).

import { useCreateInvitationMutation } from "../invitation-api"
import type { OrganizationInvitationDto } from "../types"
import {
  CreateInvitationForm,
  type CreateInvitationFormSubmit,
} from "./create-invitation-form"
import { useInvitationFormCopy } from "./use-invitation-form-copy"
import {
  useRoleAbilities,
  useRoleOptions,
} from "@/features/role-module/role-api"
import { useRolePlan } from "@/features/role-module/lib"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import { CreateRoleDialog } from "./create-role-dialog"

type CreateInvitationProps = {
  orgId: string
  /**
   * Narrows "Create new role" further than the checks below already do. The permission
   * (`create:role`) and the plan's `customRoles` entitlement are read here (#1956), because the
   * caller that used to be expected to pass this never did and the option rendered anyway.
   */
  canCreateRole?: boolean
  onSuccess?: (invitation: OrganizationInvitationDto) => void
}

// Composition only: strings + API behavior wired into the pure form.
export function CreateInvitation({
  orgId,
  canCreateRole = true,
  onSuccess,
}: CreateInvitationProps) {
  const { t } = useTranslation("organization-invitation")
  const [serverError, setServerError] = useState<string | null>(null)

  const createMutation = useCreateInvitationMutation(orgId)
  const abilities = useRoleAbilities(orgId)
  const plan = useRolePlan(orgId)
  const roleSource = useRoleOptions(orgId)
  const roleCombobox = useAsyncComboboxCopy()
  const createRole = useCreateOption((role: RoleDto) => ({
    id: role.id,
    name: role.name,
  }))
  const copy = useInvitationFormCopy()
  const validationMessages = useValidationMessages()

  // Unknown plan (this caller cannot read it, or the read failed) leaves the decision to
  // `create:role` alone, so a working option is never hidden on a gap.
  const mayCreateRole =
    canCreateRole && abilities.canCreate && !(plan.known && !plan.allowed)

  // Called only when Zod validation passes (the resolver guards the fields).
  const handleSubmit = async (values: CreateInvitationFormSubmit) => {
    setServerError(null)
    try {
      const response = await createMutation.mutateAsync({
        orgId,
        data: values,
      })
      onSuccess?.(response.data)
    } catch (e) {
      const parsed = parseApiError(e)
      setServerError(parsed.message || null)
    }
  }

  return (
    <>
      <CreateInvitationForm
        validationMessages={validationMessages}
        copy={copy}
        roleCombobox={roleCombobox}
        roleSource={roleSource}
        roleCreateAction={
          mayCreateRole ? createRole.action(t("actions.create")) : undefined
        }
        onSubmit={handleSubmit}
        isPending={createMutation.isPending}
        errorMessage={serverError}
      />

      {mayCreateRole && (
        <CreateRoleDialog
          orgId={orgId}
          open={createRole.open}
          onOpenChange={createRole.setOpen}
          defaultName={createRole.search} // optional prefill with what the user had typed
          onSuccess={createRole.onCreated}
        />
      )}
    </>
  )
}
