// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { MouseEvent, ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

export type PosFrameCopy = {
  /** Accessible name for the destination nav, carrying the mode's name. */
  navLabel: string
}

export type PosFrameDestination = {
  key: string
  label: string
  /**
   * Where the link leads. For a locked destination this is the signpost
   * target (the modules screen), never the destination's own route.
   */
  href: string
  /** The page on screen belongs to this destination. */
  active?: boolean
  /** Plan-excluded: shown dimmed as a signpost, with `badge` naming the plan. */
  locked?: boolean
  badge?: string
}

export type PosFrameViewProps = {
  copy: PosFrameCopy
  /** Server-localized name of the mode this frame belongs to. */
  modeLabel: string
  destinations: PosFrameDestination[]
  /**
   * The way out of the frame: the container mounts the mode switcher here,
   * because removing the sidebar removes the only exit control with it.
   */
  exitControl: ReactNode
  /** Connectivity/processing status, announced politely when it changes. */
  statusSlot?: ReactNode
  /** Person controls that must survive the frame (user, theme, language). */
  personControls?: ReactNode
  /** Rendered between the header and the page, e.g. the billing banner. */
  banner?: ReactNode
  /**
   * A destination was chosen. The container routes it through the shell
   * leave guards before navigating; the href stays on the link so the
   * destination is still a real, inspectable link.
   */
  onNavigateDestination?: (
    href: string,
    event: MouseEvent<HTMLAnchorElement>
  ) => void
  children: ReactNode
}

/**
 * The specialised POS layout frame (#624 shell slice 1): when the active
 * mode's layout is `pos`, the register gets a minimal frame — the mode's
 * name, its destinations, a status slot and the exit control — instead of
 * the standard sidebar. No sidebar markup and no `SidebarProvider`: nothing
 * in the frame needs one, and the cashier is not offered the rest of the
 * shell's navigation. The page itself renders unchanged inside `<main>`.
 */
export function PosFrameView({
  copy,
  modeLabel,
  destinations,
  exitControl,
  statusSlot,
  personControls,
  banner,
  onNavigateDestination,
  children,
}: PosFrameViewProps) {
  return (
    <div
      data-testid="pos-frame"
      className="flex min-h-0 flex-1 flex-col bg-background text-foreground"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-3 md:px-6">
        <span className="min-w-0 truncate text-base font-semibold">
          {modeLabel}
        </span>
        <nav aria-label={copy.navLabel} className="min-w-0">
          <ul className="flex flex-wrap items-center gap-1">
            {destinations.map((destination) => (
              <li key={destination.key}>
                <a
                  href={destination.href}
                  aria-current={destination.active ? "page" : undefined}
                  data-locked={destination.locked || undefined}
                  onClick={(event) =>
                    onNavigateDestination?.(destination.href, event)
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm",
                    destination.active
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                    destination.locked && "opacity-60"
                  )}
                >
                  <span className="truncate">{destination.label}</span>
                  {destination.badge ? (
                    <span className="rounded-full bg-secondary px-1.5 py-0.5 text-xs text-secondary-foreground">
                      {destination.badge}
                    </span>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <div aria-live="polite" className="text-sm text-muted-foreground">
            {statusSlot}
          </div>
          {exitControl}
          {personControls}
        </div>
      </header>
      {banner}
      {/* tabIndex={0}: this <main> is the scroll container (overflow-auto); axe `scrollable-region-focusable` requires a scrollable region to be keyboard-focusable. */}
      <main className="flex-1 overflow-auto p-6 md:p-8" tabIndex={0}>
        {children}
      </main>
    </div>
  )
}
