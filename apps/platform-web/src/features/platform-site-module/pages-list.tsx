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

import { usePlatformListSitePages } from "@/api"

/** The landing pages the platform admin owns. One row per page, links into the page editor. */
export function PagesList() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformListSitePages()
  const pages = query.data?.data ?? []

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  if (query.isError) {
    return (
      <p className="text-sm text-destructive">
        {t("site.pages.loadFailed")}
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-foreground">
          {t("site.pages.title")}
        </h1>
        {/* The nav has its own Publish entry, but publishing is the one action here that changes
            what the public sees, so it is reachable from the pages list as well. */}
        <Link
          to="/site/versions"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          {t("site.pages.publish")}
        </Link>
      </div>
      {pages.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("site.pages.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("site.pages.columns.key")}</TableHead>
              <TableHead>{t("site.pages.columns.slug")}</TableHead>
              <TableHead>{t("site.pages.columns.status")}</TableHead>
              <TableHead>{t("site.pages.columns.blocks")}</TableHead>
              <TableHead>{t("site.pages.columns.updated")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pages.map((page) => (
              <TableRow key={page.id}>
                <TableCell className="font-mono text-xs">{page.key}</TableCell>
                <TableCell className="text-muted-foreground">
                  {page.slug.en}
                  {page.slug.ar ? ` / ${page.slug.ar}` : ""}
                </TableCell>
                <TableCell>
                  <Badge variant={page.status === "published" ? "default" : "secondary"}>
                    {t(`site.status.${page.status}`)}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {page.blockCount}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(page.updatedAt).toLocaleString()}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    to="/site/$pageId"
                    params={{ pageId: page.id }}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    {t("site.pages.open")}
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
