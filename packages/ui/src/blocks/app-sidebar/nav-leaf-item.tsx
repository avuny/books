"use client"

import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"
import { cn } from "@workspace/ui/lib/utils"

import { NavTrailing } from "./nav-badge.js"
import { getLinkA11yProps, NavLink } from "./nav-link.js"
import type {
  NavItem,
  NavLinkComponent,
  NavSize,
  PhysicalSide,
} from "./types.js"

export type NavLeafItemProps = {
  item: NavItem
  isActive: boolean
  /** Router adapter used for internal links. */
  linkComponent: NavLinkComponent
  /** Side the icon-mode tooltip opens on. */
  tooltipSide: PhysicalSide
  size?: NavSize
  onNavigate?: (item: NavItem) => void
}

/** Renders a link when `href` is set, otherwise an action button. */
export function NavLeafItem({
  item,
  isActive,
  linkComponent,
  tooltipSide,
  size = "default",
  onNavigate,
}: NavLeafItemProps) {
  const handleClick = () => {
    item.onSelect?.()
    onNavigate?.(item)
  }
  const tooltip = { children: item.label, side: tooltipSide }
  const mutedClass = item.muted
    ? "text-sidebar-foreground/60 hover:text-sidebar-foreground"
    : ""
  const activeClass = isActive
    ? "relative bg-sidebar-accent text-sidebar-accent-foreground font-medium shadow-[0_2px_6px_-1px_rgb(0_0_0/0.28),inset_0_1px_0_0_rgb(255_255_255/0.14)] before:absolute before:start-0 before:top-1/2 before:-translate-y-1/2 before:h-[60%] before:w-[3px] before:rounded-e-sm before:bg-sidebar-primary before:shadow-[0_0_8px_0_var(--sidebar-primary)]"
    : ""

  const content = (
    <>
      {item.icon}
      <span className="truncate">{item.label}</span>
      <NavTrailing shortcut={item.shortcut} badge={item.badge} />
    </>
  )

  return (
    <SidebarMenuItem>
      {item.href ? (
        <SidebarMenuButton
          render={
            <NavLink
              href={item.href}
              external={item.external}
              linkComponent={linkComponent}
              onClick={handleClick}
              {...getLinkA11yProps(item, isActive)}
            />
          }
          isActive={isActive}
          size={size}
          tooltip={tooltip}
          className={cn(activeClass, mutedClass)}
        >
          {content}
        </SidebarMenuButton>
      ) : (
        <SidebarMenuButton
          isActive={isActive}
          size={size}
          tooltip={tooltip}
          disabled={item.disabled}
          onClick={handleClick}
          className={cn(activeClass, mutedClass)}
        >
          {content}
        </SidebarMenuButton>
      )}
    </SidebarMenuItem>
  )
}
