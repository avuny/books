"use client"

import * as React from "react"

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@workspace/ui/components/sidebar"

import { ChevronsUpDownIcon } from "./icons.js"
import { DefaultNavLink, NavLink } from "./nav-link.js"
import { getInitials } from "./nav-utils.js"
import type { NavItem, NavLinkComponent } from "./types.js"

export type SidebarUser = {
  name: string
  email?: string
  avatarUrl?: string
}

export type UserMenuAction = Pick<
  NavItem,
  "id" | "label" | "icon" | "href" | "external" | "onSelect" | "disabled"
> & {
  destructive?: boolean
  /** Draws a separator above this action. */
  separatorBefore?: boolean
}

export type SidebarUserMenuProps = {
  user: SidebarUser
  actions: readonly UserMenuAction[]
  /** Router adapter for `href` actions. Defaults to a plain anchor. */
  linkComponent?: NavLinkComponent
}

function UserIdentity({
  user,
  mutedClassName = "text-muted-foreground",
}: {
  user: SidebarUser
  mutedClassName?: string
}) {
  return (
    <>
      <Avatar className="size-8 rounded-lg">
        {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
        <AvatarFallback className="rounded-lg bg-sidebar-accent text-sidebar-accent-foreground">
          {getInitials(user.name)}
        </AvatarFallback>
      </Avatar>
      <span className="grid min-w-0 flex-1 text-start text-sm leading-tight">
        <span className="truncate font-medium">{user.name}</span>
        {user.email ? (
          <span className={`truncate text-xs ${mutedClassName}`}>
            {user.email}
          </span>
        ) : null}
      </span>
    </>
  )
}

export function SidebarUserMenu({
  user,
  actions,
  linkComponent = DefaultNavLink,
}: SidebarUserMenuProps) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="border border-white/[0.08] bg-white/[0.05] shadow-[0_1px_3px_0_rgb(0_0_0/0.18),inset_0_1px_0_0_rgb(255_255_255/0.08)] hover:bg-white/[0.09] group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:shadow-none"
              >
                <UserIdentity
                  user={user}
                  mutedClassName="text-sidebar-foreground/65"
                />
                <ChevronsUpDownIcon className="ms-auto" />
              </SidebarMenuButton>
            }
          />
          <DropdownMenuContent
            side="top"
            align="start"
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex items-center gap-2 p-1 font-normal">
                <UserIdentity user={user} />
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {actions.map((action) => (
              <React.Fragment key={action.id}>
                {action.separatorBefore ? <DropdownMenuSeparator /> : null}
                <DropdownMenuItem
                  render={
                    action.href ? (
                      <NavLink
                        href={action.href}
                        external={action.external}
                        linkComponent={linkComponent}
                      />
                    ) : undefined
                  }
                  disabled={action.disabled}
                  variant={action.destructive ? "destructive" : "default"}
                  onClick={action.onSelect}
                >
                  {action.icon}
                  {action.label}
                </DropdownMenuItem>
              </React.Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
