// UI + validation only. No i18n, API, auth or navigation knowledge.
import { CheckIcon, ChevronDownIcon, LayoutGridIcon } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"

import type { ModeSwitcherOption } from "../lib"

export type ModeSwitcherCopy = {
  /** Visible prefix naming what this control switches, e.g. "App mode". */
  label: string
  /** Accessible name for the trigger, carrying the selected mode. */
  ariaLabel: string
}

export type ModeSwitcherViewProps = {
  /**
   * Icon-only trigger, for the collapsed sidebar (#1786 follow-up): the mode's name stays in the
   * accessible label and the tooltip, and the dropdown is unchanged.
   */
  compact?: boolean
  /**
   * Quieter rendering for the sidebar head (#1804): no border and no background until hover, and no
   * visible "App mode" prefix, because the organization above it is the primary control and the
   * mode is a secondary selector. The prefix stays in the accessible label, and the selected name
   * stays visible with its full value in the tooltip, so the control loses weight without losing
   * what it is or what it says.
   */
  quiet?: boolean
  copy: ModeSwitcherCopy
  selectedLabel: string
  options: (ModeSwitcherOption & { href: string })[]
  /**
   * A mode was chosen. The container routes it through the shell leave guards before navigating;
   * the href stays on the item so the destination is still a real, inspectable link.
   */
  onSelectMode: (modeId: string) => void
}

/**
 * The shell's App Mode switcher (#622 slice 1), distinct from the organization switcher beside it:
 * the organization decides whose data this is, the mode decides which workspace of that
 * organization is showing. Options are links to the workspace route; the server re-resolves the
 * requested mode on arrival, so a stale or unauthorized option can never grant anything.
 */
export function ModeSwitcherView({
  compact = false,
  quiet = false,
  copy,
  selectedLabel,
  options,
  onSelectMode,
}: ModeSwitcherViewProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant={compact || quiet ? "ghost" : "outline"}
            size={compact ? "icon" : "sm"}
            aria-label={copy.ariaLabel}
            title={selectedLabel}
            data-testid="mode-switcher"
            className={
              compact
                ? "size-9 rounded-lg"
                : quiet
                  ? "w-full min-w-0 justify-start text-muted-foreground hover:text-foreground"
                  : "max-w-full min-w-0"
            }
          >
            <LayoutGridIcon className="size-4 shrink-0" aria-hidden />
            {compact ? null : (
              <>
                {quiet ? null : (
                  <span className="hidden text-muted-foreground sm:inline">
                    {copy.label}
                  </span>
                )}
                <span className="truncate font-medium">{selectedLabel}</span>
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
        {/* Base UI refuses a menu label outside a group: opening this menu threw "MenuGroupContext is missing"
            and the shell's error boundary took the page (#1711). The group is also what gives the label its
            accessible meaning - it names the options under it. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>{copy.label}</DropdownMenuLabel>
          {options.map((option) => (
            <DropdownMenuItem
              key={option.modeId}
              nativeButton={false}
              render={
                <a
                  href={option.href}
                  aria-current={option.active ? "page" : undefined}
                  data-mode-id={option.modeId}
                />
              }
              onClick={(event) => {
                event.preventDefault()
                onSelectMode(option.modeId)
              }}
            >
              <span className="flex-1 truncate">{option.label}</span>
              {option.active ? (
                <CheckIcon className="size-4" aria-hidden />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
