import { useTranslation } from "react-i18next"

import { Checkbox } from "@workspace/ui/components/checkbox"
import { modeAccessState, setModeAccess } from "@avuny/contracts"
import type { PermissionStatement } from "@avuny/contracts"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { groupRowsByApplication } from "../lib/group-mode-rows"
import {
  countHiddenStatements,
  getGroupSelectionState,
  hasGrant,
  setGroupPermissions,
  togglePermission,
} from "../lib"
import type { PermissionGroup, PermissionStatementDto } from "../types"
import type {
  RoleModeRowOption,
  RolePermissionsFieldCopy,
  RolePermissionsOptions,
} from "./role-form-types"

export interface RolePermissionsFieldProps {
  copy: RolePermissionsFieldCopy
  options: RolePermissionsOptions
  /** The role's full statement list. Statements the picker can't show are kept. */
  value: PermissionStatementDto[]
  onChange: (value: PermissionStatementDto[]) => void
  disabled?: boolean
  /** Already localized. */
  errorMessage?: string
  className?: string
  /**
   * True when the role being edited is a global system role (#735 item 9). Its mode statements are
   * shared, not this organization's, and the section says so rather than letting an editor assume
   * the rows only affect one organization.
   */
  isSystemRole?: boolean
}

/** Pick catalog permissions: one card per resource with a select-all header. */
export function RolePermissionsField({
  copy,
  options,
  value,
  onChange,
  disabled = false,
  errorMessage,
  className,
  isSystemRole = false,
}: RolePermissionsFieldProps) {
  const { i18n } = useTranslation()
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
  const { groups, isLoading, getResourceLabel, getActionLabel } = options
  const hiddenCount = isLoading ? 0 : countHiddenStatements(value, groups)

  return (
    <fieldset
      className={cn("grid gap-3", className)}
      aria-busy={isLoading}
      aria-invalid={errorMessage ? true : undefined}
    >
      <div className="grid gap-1">
        <legend className="text-sm font-medium text-foreground">
          {copy.label}
        </legend>
        {copy.description ? (
          <p className="text-xs text-muted-foreground">{copy.description}</p>
        ) : null}
      </div>

      {isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      ) : groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : (
        // No inner scroll: the dialog already scrolls (`RoleDialog` sets max-h-[90dvh]
        // overflow-y-auto), and a capped list inside a scrolling dialog clipped the last
        // permission group mid-row at the point the Mode Access section begins. In the
        // captures that read as the new section overlapping the Members card, and on a
        // 390px screen it hid that group entirely.
        <div className="grid gap-3">
          {groups.map((group) => (
            <PermissionGroupCard
              key={group.resource}
              group={group}
              value={value}
              onChange={onChange}
              disabled={disabled}
              resourceLabel={getResourceLabel(group.resource)}
              getActionLabel={getActionLabel}
            />
          ))}
        </div>
      )}

      <ModeAccessRows
        copy={copy}
        locale={locale}
        isSystemRole={isSystemRole}
        rows={options.modes}
        modeSource={options.modeSource}
        isLoading={options.modesLoading}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />

      {hiddenCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          {copy.advancedNote(hiddenCount)}
        </p>
      ) : null}

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </fieldset>
  )
}

interface PermissionGroupCardProps {
  group: PermissionGroup
  value: PermissionStatementDto[]
  onChange: (value: PermissionStatementDto[]) => void
  disabled: boolean
  resourceLabel: string
  getActionLabel: (action: string) => string
}

function PermissionGroupCard({
  group,
  value,
  onChange,
  disabled,
  resourceLabel,
  getActionLabel,
}: PermissionGroupCardProps) {
  const state = getGroupSelectionState(value, group)

  return (
    <div className="rounded-lg border border-border bg-card p-3 text-card-foreground">
      <label className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Checkbox
          checked={state === "all"}
          indeterminate={state === "some"}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onChange(setGroupPermissions(value, group, !!checked))
          }
        />
        {resourceLabel}
      </label>

      <div className="mt-3 grid grid-cols-2 gap-2 ps-6 sm:grid-cols-3">
        {group.actions.map((action) => (
          <label
            key={action}
            className="flex items-center gap-2 text-sm text-muted-foreground"
          >
            <Checkbox
              checked={hasGrant(value, action, group.resource)}
              disabled={disabled}
              onCheckedChange={() =>
                onChange(togglePermission(value, action, group.resource))
              }
            />
            {getActionLabel(action)}
          </label>
        ))}
      </div>
    </div>
  )
}

/**
 * What the row's select shows for a computed state.
 *
 * A wildcard state has no scoped statement of its own, so the control shows the effect the server
 * will apply rather than the absence that produced it: `wildcard-deny` reads as Deny, and the Allow
 * option is disabled beside it with the reason, because offering a choice the server ignores is the
 * silent no-op this section exists to avoid.
 */
export function displayState(state: string): "inherit" | "allow" | "deny" {
  if (state === "deny" || state === "wildcard-deny") return "deny"
  if (state === "allow" || state === "wildcard-allow") return "allow"
  return "inherit"
}


interface ModeAccessRowsProps {
  copy: RolePermissionsFieldCopy
  rows: RoleModeRowOption[]
  /** The interface language, for the application names stored in both locales. */
  locale: "en" | "ar"
  isSystemRole: boolean
  modeSource: "catalog" | "fallback" | null
  isLoading: boolean
  value: PermissionStatementDto[]
  onChange: (value: PermissionStatementDto[]) => void
  disabled: boolean
}

/**
 * Mode Access (#735 step b, SPEC 4.6): one row per mode the organization owns.
 *
 * Three states, and "Inherit" is a real choice rather than a blank: the absence of a statement
 * means another role may still open the mode, so the row says so instead of implying a denial.
 * A retired mode is shown and disabled rather than dropped — a stored grant on it stays valid, and
 * a picker that hid it would strip that grant on the next save.
 *
 * The two "not a list" states are kept apart on purpose: an organization with no application
 * assigned really has no modes, while a failed catalog read is showing this build's registry and
 * must say so, because an editor that read a failure as "no modes" would strip grants on save.
 */
function ModeAccessRows({
  copy,
  locale,
  isSystemRole,
  rows,
  modeSource,
  isLoading,
  value,
  onChange,
  disabled,
}: ModeAccessRowsProps) {
  if (isLoading) return null

  // The editor's statements arrive as the API's DTO, whose `resource` and `action` are plain
  // strings; the shared helpers take the typed statement. Narrowing once here keeps every call
  // below honest instead of casting each result.
  const asStatements = (list: PermissionStatementDto[]): PermissionStatement[] =>
    list.map((s) => ({
      effect: s.effect,
      resource: s.resource as PermissionStatement["resource"],
      action: s.action as PermissionStatement["action"],
      resourceId: s.resourceId,
    }))

  const choose = (modeId: string, raw: string) => {
    const choice = raw === "allow" || raw === "deny" ? raw : "inherit"
    onChange(setModeAccess(asStatements(value), modeId, choice))
  }

  const shownState = (modeId: string) => modeAccessState(asStatements(value), modeId)

  return (
    <div
      className="grid gap-2 rounded-lg border border-border p-3"
      data-testid="role-mode-access"
    >
      <div className="grid gap-1">
        <p className="text-sm font-medium text-foreground">{copy.modes.label}</p>
        <p className="text-xs text-muted-foreground">{copy.modes.description}</p>
      </div>

      {isSystemRole ? (
        <p role="note" className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
          {copy.modes.systemRole}
        </p>
      ) : null}

      {modeSource === "fallback" ? (
        <p role="status" className="rounded-md bg-muted p-2 text-xs text-muted-foreground">
          {copy.modes.fallback}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {copy.modes.empty}
        </p>
      ) : (
        <ul className="grid gap-2">
          {groupRowsByApplication(rows, locale).map((group) => (
            <li key={group.applicationKey} className="grid gap-2">
              {group.label ? (
                <p
                  className="text-xs font-medium text-muted-foreground"
                  data-testid="role-mode-application"
                >
                  {group.label}
                </p>
              ) : null}
              <ul className="grid gap-2">
                {group.rows.map((row) => (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card p-2"
            >
              <span className="text-sm text-foreground">
                {row.label}
                {row.retired ? (
                  <span className="ms-2 text-xs text-muted-foreground">
                    {copy.modes.retired}
                  </span>
                ) : null}
              </span>
              {shownState(row.id) === "wildcard-deny" ? (
                <p className="basis-full text-xs text-muted-foreground">
                  {copy.modes.wildcardDeny}
                </p>
              ) : null}
              <select
                className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                aria-label={row.label}
                value={displayState(shownState(row.id))}
                disabled={disabled || row.retired}
                onChange={(e) => choose(row.id, e.target.value)}
              >
                <option value="inherit">{copy.modes.state.inherit}</option>
                <option
                  value="allow"
                  disabled={shownState(row.id) === "wildcard-deny"}
                >
                  {copy.modes.state.allow}
                </option>
                <option value="deny">{copy.modes.state.deny}</option>
              </select>
            </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
