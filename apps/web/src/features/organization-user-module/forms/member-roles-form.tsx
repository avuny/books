import { useState } from "react"

import { SubmitButton } from "@workspace/ui/blocks/form"
import { Checkbox } from "@workspace/ui/components/checkbox"

import { heldRolesFirst, sameRoleIds, toggleRoleId } from "../lib"
import type { MemberRoleOption } from "../types"
import type { MemberRolesFormCopy } from "./member-form-types"

type MemberRolesFormProps = {
  copy: MemberRolesFormCopy
  roles: MemberRoleOption[]
  /** The roles the member holds now; the form starts from exactly this set. */
  currentRoleIds: string[]
  onSubmit: (roleIds: string[]) => void
  isPending: boolean
  /** Already localized. Shown above the button. */
  errorMessage?: string | null
}

// UI only: a checkbox per assignable role. Saving replaces the member's set
// with the checked one, so an unchecked role is a removal, not a no-op.
export function MemberRolesForm({
  copy,
  roles,
  currentRoleIds,
  onSubmit,
  isPending,
  errorMessage,
}: MemberRolesFormProps) {
  const [selected, setSelected] = useState<string[]>(currentRoleIds)
  // Order once, from the assignments the dialog opened with: held roles on
  // top so they are visible without scrolling, and no reshuffle while the
  // user toggles boxes.
  const [orderedRoles] = useState(() => heldRolesFirst(roles, currentRoleIds))
  const unchanged = sameRoleIds(selected, currentRoleIds)

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(selected)
      }}
      className="space-y-4"
    >
      <fieldset disabled={isPending} className="space-y-2">
        <legend className="text-sm font-medium text-foreground">
          {copy.legend}
        </legend>
        {roles.length === 0 ? (
          <p className="text-sm text-muted-foreground">{copy.empty}</p>
        ) : (
          <div className="max-h-80 space-y-1 overflow-y-auto pe-1">
            {orderedRoles.map((role) => (
              <label
                key={role.id}
                className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-muted"
              >
                <Checkbox
                  className="mt-0.5"
                  checked={selected.includes(role.id)}
                  onCheckedChange={() =>
                    setSelected((current) => toggleRoleId(current, role.id))
                  }
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    {role.name}
                  </span>
                  {role.description ? (
                    <span className="block text-sm text-muted-foreground">
                      {role.description}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <SubmitButton
        className="w-full"
        loading={isPending}
        disabled={unchanged || roles.length === 0}
        label={copy.submitLabel}
        loadingLabel={copy.submittingLabel}
      />
    </form>
  )
}
