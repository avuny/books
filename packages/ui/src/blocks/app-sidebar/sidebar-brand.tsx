"use client"

import type { LucideIcon } from "lucide-react"

import { cn } from "@workspace/ui/lib/utils"

export type SidebarBrandProps = {
  icon: LucideIcon
  label: string
  className?: string
}

/**
 * The wordmark at the top of a sidebar.
 *
 * The sidebar is a dark surface in both themes, so the text has to use the
 * sidebar's own foreground token rather than the page foreground. `text-foreground`
 * is near black in the light theme and renders as an almost invisible header on
 * the dark panel, which reads as a broken page rather than a styling nit.
 */
export function SidebarBrand({
  icon: Icon,
  label,
  className,
}: SidebarBrandProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-2 overflow-hidden px-3 py-2 text-sm font-semibold text-sidebar-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0",
        className
      )}
    >
      <Icon
        className="size-4 shrink-0 text-sidebar-foreground/70"
        aria-hidden="true"
      />
      <span className="truncate group-data-[collapsible=icon]:hidden">
        {label}
      </span>
    </div>
  )
}
