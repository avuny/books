import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { usePlatformListOrganizations } from "@/api"

const PAGE = 25

/** Organizations, newest first, with search and status filter (A4-01). Read only. */
export function OrganizationList() {
  const { t } = useTranslation("platform-admin")
  const [draft, setDraft] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<"" | "active" | "suspended" | "closed">(
    ""
  )
  // Cursor stack: [] is page one, each Next pushes the cursor that opens the following page.
  const [cursors, setCursors] = useState<string[]>([])
  const cursor = cursors[cursors.length - 1]

  const query = usePlatformListOrganizations({
    limit: PAGE,
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(cursor ? { cursor } : {}),
  })
  const data = query.data?.data

  const reset = () => setCursors([])

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("organizations.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("organizations.description")}
        </p>
      </div>

      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(draft.trim())
          reset()
        }}
      >
        <Input
          className="max-w-sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("organizations.searchPlaceholder")}
        />
        <NativeSelect
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status)
            reset()
          }}
        >
          <NativeSelectOption value="">
            {t("organizations.anyStatus")}
          </NativeSelectOption>
          <NativeSelectOption value="active">active</NativeSelectOption>
          <NativeSelectOption value="suspended">suspended</NativeSelectOption>
          <NativeSelectOption value="closed">closed</NativeSelectOption>
        </NativeSelect>
        <Button type="submit" variant="outline">
          {t("organizations.search")}
        </Button>
      </form>

      {query.isPending || !data ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          {t("shell.loading")}
        </div>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("organizations.columns.name")}</TableHead>
                <TableHead>{t("organizations.columns.owner")}</TableHead>
                <TableHead>{t("organizations.columns.plan")}</TableHead>
                <TableHead>{t("organizations.columns.members")}</TableHead>
                <TableHead>{t("organizations.columns.status")}</TableHead>
                <TableHead>{t("organizations.columns.created")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link
                      to="/organizations/$orgId"
                      params={{ orgId: o.id }}
                      className="font-medium hover:underline"
                    >
                      {o.name}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">
                      {o.code}
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {o.ownerEmail ?? "-"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {o.planName ?? "-"}
                    {o.subscriptionStatus && (
                      <Badge variant="outline" className="ml-2">
                        {o.subscriptionStatus}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>{o.memberCount}</TableCell>
                  <TableCell>
                    <Badge
                      variant={o.status === "active" ? "secondary" : "outline"}
                    >
                      {o.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {o.createdAt.slice(0, 10)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.items.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {t("organizations.none")}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={cursors.length === 0}
              onClick={() => setCursors((c) => c.slice(0, -1))}
            >
              {t("organizations.previous")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!data.nextCursor}
              onClick={() =>
                data.nextCursor && setCursors((c) => [...c, data.nextCursor!])
              }
            >
              {t("organizations.next")}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
