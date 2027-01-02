import type { ComponentType, MouseEvent } from "react"
import { useMemo } from "react"
import { Link, useLocation, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import {
  ArrowLeftRightIcon,
  BadgeDollarSignIcon,
  BookOpenIcon,
  BoxesIcon,
  BriefcaseBusinessIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CalendarXIcon,
  ChartColumnIcon,
  CircleIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  ClockIcon,
  ContactIcon,
  CreditCardIcon,
  FileTextIcon,
  HammerIcon,
  HandCoinsIcon,
  HistoryIcon,
  LayersIcon,
  LayoutDashboardIcon,
  ListChecksIcon,
  ListTreeIcon,
  LogOutIcon,
  MailIcon,
  MegaphoneIcon,
  NetworkIcon,
  PackageIcon,
  PercentIcon,
  ReceiptIcon,
  RulerIcon,
  Settings2Icon,
  SettingsIcon,
  ShieldCheckIcon,
  ShieldIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  SlidersIcon,
  StarIcon,
  TagsIcon,
  TargetIcon,
  ToggleRightIcon,
  TruckIcon,
  Undo2Icon,
  UserIcon,
  UserPlusIcon,
  UserSearchIcon,
  UsersIcon,
  UsersRoundIcon,
  WarehouseIcon,
} from "lucide-react"
import { AppSidebar } from "@workspace/ui/blocks/app-sidebar"
import { OrgSidebarIdentity } from "./org-sidebar-identity"
import {
  SidebarUserMenu,
  type SidebarUser,
  type UserMenuAction,
} from "@workspace/ui/blocks/app-sidebar"
import type {
  Direction,
  NavLinkComponent,
  NavSection,
} from "@workspace/ui/blocks/app-sidebar/types"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { getGetMySidebarQueryKey, useGetMySidebar, useGetMe } from "@/api"
import { useSignOutHandler } from "@/features/auth/sign-out/use-sign-out-handler"
import { ROUTES } from "@/features/routes"
import {
  bypassesLeaveGuards,
  routeModeState,
  modeSidebarState,
  orgRelativePath,
  navigateThroughLeaveGuards,
} from "@/features/workspace-module/lib"
import {
  useClearStaleSavedMode,
  useRequestedMode,
} from "@/features/workspace-module/components/use-requested-mode"
import { useModeWorkspace } from "@/features/workspace-module/workspace-api"

/**
 * Sidebar links route through the shell leave guards (#622 slice 2): a screen holding work
 * leaving would destroy (the #624 POS cart) registers a guard and can refuse or settle it
 * first. Modified clicks keep plain-link behaviour (new tab/window is not leaving this
 * screen); with no guard registered navigation is indistinguishable from a plain link.
 * The href stays a real, inspectable link either way.
 */
const RouterNavLink: NavLinkComponent = ({
  href,
  children,
  onClick,
  ...rest
}) => {
  const navigate = useNavigate()
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (bypassesLeaveGuards(event)) return
    event.preventDefault()
    void navigateThroughLeaveGuards(
      { kind: "sidebar-navigation", target: href },
      () => navigate({ to: href })
    )
  }
  return (
    <Link to={href} onClick={handleClick} {...rest}>
      {children}
    </Link>
  )
}

// Legacy sidebar options carry an icon name; mode-workspace destinations carry only their
// catalog key (#622 slice 2), so the map is keyed by both vocabularies. The `general.*`
// entries mirror the icon the mode catalog declares for each destination; a key the map does
// not know renders the Circle fallback rather than guessing.
const ICON_MAP: Record<string, ComponentType<{ className?: string }>> = {
  user: UserIcon,
  users: UsersIcon,
  "users-round": UsersRoundIcon,
  role: ShieldCheckIcon,
  shield: ShieldIcon,
  "shield-check": ShieldCheckIcon,
  organization: Building2Icon,
  "building-2": Building2Icon,
  supplier: TruckIcon,
  truck: TruckIcon,
  purchaseOrder: ClipboardListIcon,
  "clipboard-list": ClipboardListIcon,
  "clipboard-check": ClipboardCheckIcon,
  customer: ContactIcon,
  contact: ContactIcon,
  salesOrder: ShoppingBagIcon,
  "shopping-bag": ShoppingBagIcon,
  "shopping-cart": ShoppingCartIcon,
  invoice: FileTextIcon,
  "file-text": FileTextIcon,
  receipt: ReceiptIcon,
  report: ChartColumnIcon,
  "chart-column": ChartColumnIcon,
  item: PackageIcon,
  package: PackageIcon,
  unit: RulerIcon,
  ruler: RulerIcon,
  unitCollection: LayersIcon,
  layers: LayersIcon,
  warehouse: WarehouseIcon,
  "badge-dollar-sign": BadgeDollarSignIcon,
  boxes: BoxesIcon,
  tags: TagsIcon,
  "arrow-left-right": ArrowLeftRightIcon,
  "list-checks": ListChecksIcon,
  "list-tree": ListTreeIcon,
  star: StarIcon,
  target: TargetIcon,
  hammer: HammerIcon,
  percent: PercentIcon,
  mail: MailIcon,
  megaphone: MegaphoneIcon,
  organizationInvitation: MailIcon,
  sliders: SlidersIcon,
  "undo-2": Undo2Icon,
  history: HistoryIcon,
  "book-open": BookOpenIcon,
  "user-plus": UserPlusIcon,
  "user-search": UserSearchIcon,
  "calendar-clock": CalendarClockIcon,
  "calendar-days": CalendarDaysIcon,
  "calendar-x": CalendarXIcon,
  clock: ClockIcon,
  network: NetworkIcon,
  briefcase: BriefcaseIcon,
  "briefcase-business": BriefcaseBusinessIcon,
  "hand-coins": HandCoinsIcon,
  "layout-dashboard": LayoutDashboardIcon,
  settings: SettingsIcon,
  "credit-card": CreditCardIcon,
  "toggle-right": ToggleRightIcon,
  // Mode-workspace destination keys (catalog `general.*`), icon per the mode catalog.
  "general.items": PackageIcon,
  "general.item-categories": TagsIcon,
  "general.units": RulerIcon,
  "general.unit-collections": LayersIcon,
  "general.warehouses": WarehouseIcon,
  "general.stock-movements": ArrowLeftRightIcon,
  "general.inventory-adjustments": SlidersIcon,
  "general.inventory-transfers": TruckIcon,
  "general.boms": ListTreeIcon,
  "general.assembly-orders": ClipboardListIcon,
  "general.assembly-cost-types": HammerIcon,
  "general.customers": ContactIcon,
  "general.sales-orders": ClipboardCheckIcon,
  "general.sales-invoices": FileTextIcon,
  "general.sales-credit-notes": FileTextIcon,
  "general.customer-payments": BadgeDollarSignIcon,
  "general.vendors": TruckIcon,
  "general.purchase-orders": ClipboardListIcon,
  "general.vendor-bills": FileTextIcon,
  "general.vendor-payments": BadgeDollarSignIcon,
  "general.leads": UserPlusIcon,
  "general.opportunities": TargetIcon,
  "general.follow-ups": CalendarClockIcon,
  "general.campaigns": MegaphoneIcon,
  "general.self-service": UserIcon,
  "general.employees": UserIcon,
  "general.departments": NetworkIcon,
  "general.positions": BriefcaseIcon,
  "general.recruitment": BriefcaseBusinessIcon,
  "general.applicants": UserSearchIcon,
  "general.checklists": ListChecksIcon,
  "general.settlements": ReceiptIcon,
  "general.reviews": StarIcon,
  "general.goals": TargetIcon,
  "general.training": ClipboardListIcon,
  "general.certifications": ShieldCheckIcon,
  "general.reports": ChartColumnIcon,
  "general.attendance": ClockIcon,
  "general.shifts": CalendarClockIcon,
  "general.holidays": CalendarDaysIcon,
  "general.leave-requests": CalendarXIcon,
  "general.leave-types": TagsIcon,
  "general.expense-claims": ReceiptIcon,
  "general.advances-loans": HandCoinsIcon,
  "general.overview": LayoutDashboardIcon,
  "general.settings": SettingsIcon,
  "general.plan": CreditCardIcon,
  "general.suite-controls": ToggleRightIcon,
  "general.members": UsersRoundIcon,
  "general.roles": ShieldCheckIcon,
  "general.invitations": MailIcon,
  "general.tax": PercentIcon,
}

function renderSidebarIcon(iconKey?: string | null) {
  if (!iconKey) return <CircleIcon className="size-4" />
  const Icon = ICON_MAP[iconKey] ?? CircleIcon
  return <Icon className="size-4" />
}

function resolveOptionHref(orgId: string, path: string): string {
  if (!path || path === "/") {
    return `/organization/${orgId}`
  }
  const cleanPath = path.startsWith("/") ? path : `/${path}`
  return `/organization/${orgId}${cleanPath}`
}

export function OrgDashboardSidebar({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("organization")
  const { t: tWorkspace } = useTranslation("workspace")
  const location = useLocation()
  const dir = (i18n.dir?.() ?? "ltr") as Direction
  const currentLang = i18n.language ?? "en"

  const { data: sidebarResponse, isLoading } = useGetMySidebar(orgId, {
    query: {
      queryKey: [...getGetMySidebarQueryKey(orgId), currentLang],
    },
  })

  // The selected mode's sections drive the sidebar when the workspace response offers a mode
  // (#622 slice 2). Same shared derivation as the ModeSwitcher (#622 slice 4: URL mode >
  // saved preference > server default), so React Query dedupes to one request per
  // organization and requested mode, and the member's mode follows them off the workspace
  // route. Routes stay canonical and mode-independent.
  const mode = useRequestedMode(orgId)
  const workspace = useModeWorkspace(orgId, mode.requested.mode, {
    enabled: mode.ready,
  })
  useClearStaleSavedMode(mode, workspace.isError ? undefined : workspace.data)
  const workspaceData = workspace.isError ? undefined : workspace.data
  // Deep link into another mode's route: show that mode's sections (#1809), the
  // same route-ownership derivation the switcher uses so they cannot disagree.
  const modeState = modeSidebarState(
    workspaceData,
    routeModeState(
      workspaceData,
      orgRelativePath(location.pathname, orgId) ?? "",
      // Same explicit-entry rule as the switcher and frame (#624/#1866).
      mode.requested.source === "url" ? mode.requested.mode : undefined
    )
  )

  // Current user data
  const { data: meResponse, isLoading: isMeLoading } = useGetMe()
  const me = meResponse?.data
  const sidebarUser: SidebarUser = useMemo(
    () => ({
      name: me?.name ?? "",
      email: me?.identifier,
      avatarUrl: me?.avatarUrl ?? undefined,
    }),
    [me]
  )

  const { submit: handleSignOut } = useSignOutHandler()

  const userActions: UserMenuAction[] = [
    {
      id: "profile",
      label: t("dashboard.userMenu.profile"),
      icon: <UserIcon className="size-4" />,
      href: ROUTES.user.settings,
    },
    {
      id: "org-settings",
      label: t("dashboard.userMenu.orgSettings"),
      icon: <Settings2Icon className="size-4" />,
      href: ROUTES.app.settings(orgId),
    },
    {
      id: "sign-out",
      label: t("dashboard.userMenu.signOut"),
      icon: <LogOutIcon className="size-4" />,
      onSelect: handleSignOut,
      destructive: true,
      separatorBefore: true,
    },
  ]

  // Wait for the workspace query to settle before choosing a source: flashing the legacy
  // sections and then swapping reads as broken navigation and breaks capture determinism.
  // On error, or when no mode is available, the legacy sections render unchanged — an
  // organization without a published assignment keeps working navigation, and no mode is
  // ever invented client-side. Global destinations (settings, profile, home) stay outside
  // the mode sections, where they already live in the navbar and user menu.
  const loading =
    workspace.isPending || (modeState.source === "legacy" && isLoading)

  const sections: readonly NavSection[] = useMemo(() => {
    if (loading) return []

    if (modeState.source === "mode") {
      return modeState.sections.map((section) => ({
        id: `mode-section-${section.key}`,
        label: section.label,
        items: section.items.map((item, index) => {
          // A destination the plan excludes is a signpost, not a page: shown dimmed with
          // the plan that includes it, leading to the modules screen, exactly like a locked
          // legacy option. It never opens the destination.
          if (item.locked) {
            return {
              id: `mode-destination-${section.key}-${item.key}-${index}`,
              label: item.label,
              icon: renderSidebarIcon(item.key),
              href: `${ROUTES.app.settings(orgId)}/modules`,
              muted: true,
              badge: {
                text: item.locked.plan ?? t("sidebar.locked"),
                variant: "secondary" as const,
              },
            }
          }
          const href = resolveOptionHref(orgId, item.route)
          return {
            id: `mode-destination-${section.key}-${item.key}-${index}`,
            label: item.label,
            icon: renderSidebarIcon(item.key),
            href,
            exact: href === `/organization/${orgId}`,
          }
        }),
      }))
    }

    // Shell destination (#1866 case 2): the shell's own destinations are the current
    // context, not the previous mode's sections. Belongs to nothing (case 3): say so
    // instead of presenting an unrelated mode's menu; the page itself carries the
    // way back.
    if (modeState.source === "shell") {
      return [
        {
          id: "shell-section",
          label: tWorkspace("shellSection"),
          items: modeState.items.map((item, index) => {
            const href = resolveOptionHref(orgId, item.route)
            return {
              id: `shell-destination-${item.key}-${index}`,
              label: item.label,
              icon: renderSidebarIcon(item.key),
              href,
              exact: href === `/organization/${orgId}`,
            }
          }),
        },
      ]
    }
    // No mode is selected and this page belongs to none (#2201): say that about the mode, which
    // is what is actually true here. The page-level sentence ("this page is not part of any app
    // mode") is `noModeTitle`/`noModeBody` in the page itself, where a page really can be outside
    // every mode; repeating it in the sidebar next to a page that renders fine told the reader the
    // screen they were looking at was unavailable.
    if (modeState.source === "none") {
      return [
        {
          id: "no-mode-section",
          label: tWorkspace("noModeSelected"),
          items: [
            {
              id: "no-mode-note",
              label: tWorkspace("noModeHint"),
              icon: renderSidebarIcon(undefined),
              href: `/organization/${orgId}/workspace`,
              muted: true,
            },
          ],
        },
      ]
    }

    const headings = sidebarResponse?.data ?? []
    return headings.map((heading) => ({
      id: `sidebar-heading-${heading.id}`,
      label: heading.label,
      items: heading.options.map((option) => {
        // A suite the plan excludes is a signpost, not a page: shown dimmed with the plan that
        // includes it, and it leads to the modules screen, which says why it is off and how to get
        // it. An entry that looks clickable and does nothing reads as broken (#957).
        if (option.locked) {
          return {
            id: `sidebar-option-${option.id}`,
            label: option.label,
            icon: renderSidebarIcon(option.icon),
            href: `${ROUTES.app.settings(orgId)}/modules`,
            muted: true,
            badge: {
              text: option.locked.plan ?? t("sidebar.locked"),
              variant: "secondary" as const,
            },
          }
        }
        const href = resolveOptionHref(orgId, option.path)
        return {
          id: `sidebar-option-${option.id}`,
          label: option.label,
          icon: renderSidebarIcon(option.icon),
          href,
          exact: href === `/organization/${orgId}`,
        }
      }),
    }))
  }, [loading, modeState, sidebarResponse?.data, orgId, t, tWorkspace])

  return (
    <AppSidebar
      sections={sections}
      loading={loading}
      header={<OrgSidebarIdentity orgId={orgId} />}
      footer={
        isMeLoading ? (
          <div className="flex items-center gap-2 p-2">
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <div className="flex flex-1 flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
              <Skeleton className="h-3.5 w-24 rounded" />
              <Skeleton className="h-2.5 w-32 rounded" />
            </div>
          </div>
        ) : (
          <SidebarUserMenu
            user={sidebarUser}
            actions={userActions}
            linkComponent={RouterNavLink}
          />
        )
      }
      currentPath={location.pathname}
      linkComponent={RouterNavLink}
      dir={dir}
      navLabel={t("dashboard.sidebarLabel")}
    />
  )
}
