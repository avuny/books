import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import { buttonVariants } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { usePlatformListPlans } from "@/api"

import { ModuleTextEditor } from "./module-text-editor"

export function PlansList() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformListPlans()
  const plans = query.data?.data ?? []

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold text-foreground">
        {t("plans.title")}
      </h1>
      {plans.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("plans.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("plans.columns.code")}</TableHead>
              <TableHead>{t("plans.columns.name")}</TableHead>
              <TableHead>{t("plans.columns.tier")}</TableHead>
              <TableHead>{t("plans.columns.published")}</TableHead>
              <TableHead>{t("plans.columns.draft")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {plans.map((plan) => (
              <TableRow key={plan.id}>
                <TableCell className="font-mono text-xs">{plan.code}</TableCell>
                <TableCell>{plan.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {plan.tier}
                </TableCell>
                <TableCell>
                  {plan.publishedVersion === null ? (
                    <Badge variant="outline">{t("plans.noneBadge")}</Badge>
                  ) : (
                    `v${plan.publishedVersion}`
                  )}
                </TableCell>
                <TableCell>
                  {plan.hasDraft && (
                    <Badge variant="secondary">{t("plans.draftBadge")}</Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    to="/plans/$planId"
                    params={{ planId: plan.id }}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    {t("plans.openLabel")}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ModuleTextEditor />
    </div>
  )
}
