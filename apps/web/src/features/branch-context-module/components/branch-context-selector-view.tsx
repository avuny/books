// UI only. No i18n, API, auth or navigation knowledge: copy and state arrive
// already resolved, exactly as the mode switcher view beside it in the shell.
import { Building2Icon, CheckIcon, ChevronDownIcon } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"

import type { BranchContextSelectorState } from "../lib"

export type BranchContextSelectorCopy = {
  /** Visible prefix naming what this control switches, e.g. "Branch". */
  label: string
  /** Accessible name for the trigger, carrying the selected branch. */
  ariaLabel: string
  /** Accessible name when the one authorized branch is named, not switched. */
  singleAriaLabel: string
  loading: string
  error: string
  retry: string
  none: string
  noneAriaLabel: string
  /** Marker beside the organization default branch in the menu. */
  defaultLabel: string
}

export type BranchContextSelectorViewProps = {
  /** Icon-only rendering for the collapsed sidebar, as the mode switcher. */
  compact?: boolean
  copy: BranchContextSelectorCopy
  state: BranchContextSelectorState
  onSelectBranch: (branchId: string) => void
  onRetry?: () => void
}

/**
 * The shell's branch-context selector (#665 slice 1), separate from the
 * organization and App Mode selectors beside it: the organization decides
 * whose data this is, the mode which workspace shows, the branch which
 * operating location the work is scoped to. It renders only branches the
 * provider offers — already the member's authorized set — and choosing one
 * records display context; it authorizes nothing.
 */
export function BranchContextSelectorView({
  compact = false,
  copy,
  state,
  onSelectBranch,
  onRetry,
}: BranchContextSelectorViewProps) {
  if (state.kind === "loading") {
    return (
      <Button
        type="button"
        variant="ghost"
        size={compact ? "icon" : "sm"}
        disabled
        aria-busy="true"
        aria-label={copy.loading}
        data-testid="branch-context-selector"
        data-state="loading"
        className={
          compact ? "size-9 rounded-lg" : "w-full min-w-0 justify-start"
        }
      >
        <Building2Icon className="size-4 shrink-0" aria-hidden />
        {compact ? null : (
          <span className="truncate text-muted-foreground">{copy.loading}</span>
        )}
      </Button>
    )
  }

  if (state.kind === "error") {
    return (
      <div
        data-testid="branch-context-selector"
        data-state="error"
        className={cn(
          "flex min-w-0 items-center gap-1",
          compact && "justify-center"
        )}
      >
        <span role="alert" className="truncate text-sm text-destructive">
          {compact ? null : copy.error}
        </span>
        {onRetry ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRetry}
            aria-label={copy.retry}
          >
            {copy.retry}
          </Button>
        ) : null}
      </div>
    )
  }

  if (state.kind === "none") {
    return (
      <div
        data-testid="branch-context-selector"
        data-state="none"
        aria-label={copy.noneAriaLabel}
        className={cn(
          "flex min-w-0 items-center gap-2 px-2 py-1 text-sm text-muted-foreground",
          compact && "justify-center px-0"
        )}
      >
        <Building2Icon className="size-4 shrink-0" aria-hidden />
        {compact ? null : <span className="truncate">{copy.none}</span>}
      </div>
    )
  }

  if (state.kind === "single") {
    // One authorized branch: name it, never force a redundant selector.
    return (
      <div
        data-testid="branch-context-selector"
        data-state="single"
        aria-label={copy.singleAriaLabel}
        title={state.branch.label}
        className={cn(
          "flex min-w-0 items-center gap-2 px-2 py-1 text-sm",
          compact && "justify-center px-0"
        )}
      >
        <Building2Icon className="size-4 shrink-0" aria-hidden />
        {compact ? null : (
          <>
            <span className="hidden text-muted-foreground sm:inline">
              {copy.label}
            </span>
            <span className="truncate font-medium">{state.branch.label}</span>
          </>
        )}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size={compact ? "icon" : "sm"}
            aria-label={copy.ariaLabel}
            title={state.selected.label}
            data-testid="branch-context-selector"
            data-state="multiple"
            className={
              compact
                ? "size-9 rounded-lg"
                : "w-full min-w-0 justify-start text-muted-foreground hover:text-foreground"
            }
          >
            <Building2Icon className="size-4 shrink-0" aria-hidden />
            {compact ? null : (
              <>
                <span className="hidden sm:inline">{copy.label}</span>
                <span className="truncate font-medium text-foreground">
                  {state.selected.label}
                </span>
                <ChevronDownIcon
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </>
            )}
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        {/* Label inside a group, as the mode switcher: Base UI throws
            "MenuGroupContext is missing" otherwise (#1711). */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{copy.label}</DropdownMenuLabel>
          {state.branches.map((branch) => (
            <DropdownMenuItem
              key={branch.id}
              aria-current={branch.active ? "true" : undefined}
              data-branch-id={branch.id}
              onClick={() => onSelectBranch(branch.id)}
            >
              <span className="flex-1 truncate">{branch.label}</span>
              {branch.code ? (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {branch.code}
                </span>
              ) : null}
              {branch.isDefault ? (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {copy.defaultLabel}
                </span>
              ) : null}
              {branch.active ? (
                <CheckIcon className="size-4" aria-hidden />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
