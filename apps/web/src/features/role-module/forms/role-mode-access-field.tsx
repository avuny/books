import { NativeSelect, NativeSelectOption } from "@workspace/ui/components/native-select"
import { cn } from "@workspace/ui/lib/utils"

import {
  APP_MODES,
  modeAccessState,
  modeAccessWarnings,
  setModeAccess,
  type ModeAccessState,
} from "@avuny/contracts"

import type { PermissionStatementDto } from "../types"
import type { RoleModeAccessCopy } from "./role-form-types"

/** What the editor can set per mode. A wildcard is never written from here. */
type ModeChoice = "inherit" | "allow" | "deny"

const CHOICES: readonly ModeChoice[] = ["inherit", "allow", "deny"]

/** Modes the editor offers: registered and live. Planned and retired modes are not grantable. */
const EDITABLE_MODES = APP_MODES.filter(
  (mode) => mode.status !== "planned" && mode.status !== "retired"
)

/** A scoped choice maps straight through; a wildcard state leaves the row on Inherit. */
const choiceOf = (state: ModeAccessState): ModeChoice =>
  state === "allow" ? "allow" : state === "deny" ? "deny" : "inherit"

export interface RoleModeAccessFieldProps {
  copy: RoleModeAccessCopy
  /** The role's full statement list; the section edits only `access:mode` statements. */
  value: PermissionStatementDto[]
  onChange: (value: PermissionStatementDto[]) => void
  disabled?: boolean
  className?: string
}

/**
 * Mode Access section of the role editor (SPEC 4.6): one row per live mode with Inherit / Allow /
 * Deny. Inherit is the absence of a statement, so the row says "Inherit" even when another role
 * may still open the mode; wildcard grants are shown as a hint because this section never writes
 * them. Pure view: the caller owns the statements and the wording.
 */
export function RoleModeAccessField({
  copy,
  value,
  onChange,
  disabled = false,
  className,
}: RoleModeAccessFieldProps) {
  const warnings = modeAccessWarnings(value)

  return (
    <fieldset className={cn("grid gap-3", className)}>
      <div className="grid gap-1">
        <legend className="text-sm font-medium text-foreground">
          {copy.title}
        </legend>
        <p className="text-xs text-muted-foreground">{copy.description}</p>
      </div>

      <div className="grid gap-2">
        {EDITABLE_MODES.map((mode) => {
          const state = modeAccessState(value, mode.id)
          const hint =
            state === "wildcard-allow"
              ? copy.wildcardAllow
              : state === "wildcard-deny"
                ? copy.wildcardDeny
                : null
          const label = copy.modeLabel(mode.id)

          return (
            <div
              key={mode.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-card-foreground"
            >
              <div className="grid gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {label}
                </span>
                {hint ? (
                  <span className="text-xs text-muted-foreground">{hint}</span>
                ) : null}
              </div>

              <label className="flex items-center gap-2">
                <span className="sr-only">{copy.choiceLabel(label)}</span>
                <NativeSelect
                  size="sm"
                  value={choiceOf(state)}
                  disabled={disabled}
                  aria-label={copy.choiceLabel(label)}
                  onChange={(event) =>
                    onChange(
                      setModeAccess(
                        value,
                        mode.id,
                        event.target.value as ModeChoice
                      ) as PermissionStatementDto[]
                    )
                  }
                >
                  {CHOICES.map((choice) => (
                    <NativeSelectOption key={choice} value={choice}>
                      {copy[choice]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
            </div>
          )
        })}
      </div>

      {warnings.length > 0 ? (
        <ul role="status" className="grid gap-1">
          {warnings.map((warning) => (
            <li
              key={`${warning.code}:${warning.modeId}:${"permissionKey" in warning ? warning.permissionKey : ""}`}
              className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground"
            >
              {warning.code === "mode_without_destination"
                ? copy.warningModeWithoutDestination(
                    copy.modeLabel(warning.modeId)
                  )
                : copy.warningPermissionWithoutMode(
                    copy.permissionLabel(warning.permissionKey),
                    copy.modeLabel(warning.modeId)
                  )}
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  )
}
