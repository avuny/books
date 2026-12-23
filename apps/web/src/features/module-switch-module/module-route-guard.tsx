import { Link, useLocation } from "@tanstack/react-router"
import { PRODUCT_MODULES } from "@avuny/contracts/modules"
import { useTranslation } from "react-i18next"

import { buttonVariants } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

import { useModuleData, type ModuleView } from "./module-api"
import { modulesForPath } from "./route-module"

/**
 * A screen whose module this organization cannot use says so, instead of inviting work the server
 * refuses (#1080, the same defect #986 records on Customers and Vendors).
 *
 * The sidebar stopped offering a switched-off module in #1099, but a bookmark or a deep link still
 * reached the screen, rendered it in full, and only the Save came back refused. This guard sits in
 * the organization layout, so the answer is the same however the screen was reached.
 *
 * It fails open on purpose. A module read that has not answered, or that failed, lets the screen
 * render: hiding a screen because an unrelated request broke would be a worse lie than the one
 * this replaces, and the server's own gate still refuses any write it should.
 */
export function ModuleRouteGuard({
  orgId,
  children,
}: {
  orgId: string
  children: React.ReactNode
}) {
  const { t, i18n } = useTranslation("organization")
  const location = useLocation()
  const moduleKeys = modulesForPath(location.pathname, orgId)
  const data = useModuleData(orgId)

  if (!moduleKeys) return <>{children}</>
  if (data.isLoading || data.isError) return <>{children}</>
  // A screen can belong to several modules (the party union, data exchange):
  // the server serves it while any one is effective, so the panel refuses
  // only when every module it knows about is refused (#1251). A module the
  // read does not carry fails open, as before.
  const known = moduleKeys.flatMap((key) => {
    const found = data.modules.find((m) => m.key === key)
    return found ? [found] : []
  })
  if (known.length === 0 || known.some((m) => !isRefused(m)))
    return <>{children}</>
  const module = known[0]

  // The product catalog already carries the bilingual name of every module, so the panel says
  // "Sales" and "المبيعات" rather than the raw key. A key the catalog does not know (a module the
  // registry gains later) still reads as words rather than as an identifier.
  const label = (
    PRODUCT_MODULES as Record<
      string,
      { label?: { en: string; ar: string } } | undefined
    >
  )[module.key]?.label
  const name =
    label?.[i18n.language === "ar" ? "ar" : "en"] ??
    module.key.replaceAll("_", " ")
  const locked = module.state === "locked" || !module.entitled

  return (
    <div
      data-testid="module-locked-state"
      data-module={module.key}
      data-state={module.state}
      className="mx-auto flex max-w-xl flex-col items-center gap-3 px-6 py-20 text-center"
    >
      <h1 className="text-xl font-semibold text-foreground">
        {locked
          ? t("modules.gate.lockedTitle", { module: name })
          : t("modules.gate.offTitle", { module: name })}
      </h1>
      <p className="text-sm text-muted-foreground">
        {locked
          ? t("modules.gate.lockedBody")
          : module.state === "blocked_by_dependency"
            ? t("modules.blockedBy", { module: module.dependsOn.join(", ") })
            : t("modules.gate.offBody")}
      </p>
      <Link
        to="/organization/$orgId/settings/modules"
        params={{ orgId }}
        className={cn(buttonVariants({ variant: "outline" }))}
      >
        {t("modules.gate.action")}
      </Link>
    </div>
  )
}

/**
 * The states in which the screen must not render. `winding_down` and `frozen` still let the
 * organization read what it has, so they are not refusals here; the server keeps enforcing writes.
 */
function isRefused(module: ModuleView): boolean {
  // `winding_down` is readable on purpose (#1973). It is the state a module lands in when the
  // organization had it and its subscription ended: the customer must still be able to see and
  // export their own data, and the request path refuses every write with its own message (#1087).
  // Refusing the screen because the module is no longer entitled is what hid the data entirely.
  if (module.state === "winding_down") return false
  return (
    module.state === "off" ||
    module.state === "locked" ||
    module.state === "blocked_by_dependency" ||
    !module.entitled
  )
}
