import type { ComponentType } from "react"
import { useMemo } from "react"
import { Link, useLocation, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import {
  ArrowLeftRightIcon,
  BadgeDollarSignIcon,
  BoxesIcon,
  Building2Icon,
  ChartColumnIcon,
  CircleIcon,
  ClipboardListIcon,
  ContactIcon,
  FileTextIcon,
  HammerIcon,
  LayersIcon,
  ListTreeIcon,
  LogOutIcon,
  MailIcon,
  MegaphoneIcon,
  PackageIcon,
  PercentIcon,
  ReceiptIcon,
  RulerIcon,
  Settings2Icon,
  ShieldCheckIcon,
  ShieldIcon,
  ShoppingBagIcon,
  ShoppingCartIcon,
  TagsIcon,
  TruckIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
  WarehouseIcon,
} from "lucide-react"
import { AppSidebar } from "@workspace/ui/blocks/app-sidebar"
import {
  SidebarUserMenu,
  type SidebarUser,
  type UserMenuAction,
  WorkspaceSwitcher,
  type Workspace,
} from "@workspace/ui/blocks/app-sidebar"
import type {
  Direction,
  NavLinkComponent,
  NavSection,
} from "@workspace/ui/blocks/app-sidebar/types"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  getGetMySidebarQueryKey,
  useGetMySidebar,
  useGetMe,
  useListOrganizations,
} from "@/api"
import { useSignOutHandler } from "@/features/auth/sign-out/use-sign-out-handler"
import { ROUTES } from "@/features/routes"

const RouterNavLink: NavLinkComponent = ({ href, children, ...rest }) => (
  <Link to={href} {...rest}>
    {children}
  </Link>
)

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
  "list-tree": ListTreeIcon,
  hammer: HammerIcon,
  percent: PercentIcon,
  mail: MailIcon,
  megaphone: MegaphoneIcon,
  organizationInvitation: MailIcon,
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
  const location = useLocation()
  const navigate = useNavigate()
  const dir = (i18n.dir?.() ?? "ltr") as Direction
  const currentLang = i18n.language ?? "en"

  const { data: sidebarResponse, isLoading } = useGetMySidebar(orgId, {
    query: {
      queryKey: [...getGetMySidebarQueryKey(orgId), currentLang],
    },
  })

  // Org switcher data
  const { data: orgsResponse } = useListOrganizations()
  const workspaces: Workspace[] = useMemo(() => {
    const orgs = orgsResponse?.data?.items ?? []
    return orgs.map((org) => ({
      id: org.id,
      name: org.name,
    }))
  }, [orgsResponse?.data?.items])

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

  const sections: readonly NavSection[] = useMemo(() => {
    if (isLoading) return []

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
  }, [isLoading, sidebarResponse?.data, orgId, t])

  const handleOrgSelect = (selectedId: string) => {
    void navigate({ to: "/organization/$orgId", params: { orgId: selectedId } })
  }

  return (
    <AppSidebar
      sections={sections}
      loading={isLoading}
      header={
        workspaces.length > 0 ? (
          <WorkspaceSwitcher
            workspaces={workspaces}
            activeId={orgId}
            onSelect={handleOrgSelect}
            labels={{
              switchWorkspace: t("list.comboboxPlaceholder"),
              searchPlaceholder: t("list.searchPlaceholder"),
              empty: t("list.noResults"),
              create: t("list.createAction"),
            }}
          />
        ) : (
          <div className="flex items-center gap-2 p-2">
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <div className="flex flex-1 flex-col gap-1.5 group-data-[collapsible=icon]:hidden">
              <Skeleton className="h-3.5 w-24 rounded" />
              <Skeleton className="h-2.5 w-16 rounded" />
            </div>
          </div>
        )
      }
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
