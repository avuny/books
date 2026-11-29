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

import { usePlatformListUsers } from "@/api"

/** Tenant users, newest first, with search and status filter (A4-03). */
export function UserList() {
  const { t } = useTranslation("platform-admin")
  const [draft, setDraft] = useState("")
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<"" | "active" | "suspended">("")
  const [cursors, setCursors] = useState<string[]>([])
  const cursor = cursors[cursors.length - 1]
  const query = usePlatformListUsers({
    limit: 25,
    ...(search ? { search } : {}),
    ...(status ? { status } : {}),
    ...(cursor ? { cursor } : {}),
  })
  const data = query.data?.data

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("users.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("users.description")}
        </p>
      </div>
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          setSearch(draft.trim())
          setCursors([])
        }}
      >
        <Input
          className="max-w-sm"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("users.searchPlaceholder")}
        />
        <NativeSelect
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as typeof status)
            setCursors([])
          }}
        >
          <NativeSelectOption value="">
            {t("organizations.anyStatus")}
          </NativeSelectOption>
          <NativeSelectOption value="active">active</NativeSelectOption>
          <NativeSelectOption value="suspended">suspended</NativeSelectOption>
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
                <TableHead>{t("users.columns.name")}</TableHead>
                <TableHead>{t("users.columns.email")}</TableHead>
                <TableHead>{t("users.columns.organizations")}</TableHead>
                <TableHead>{t("users.columns.status")}</TableHead>
                <TableHead>{t("users.columns.lastSignIn")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <Link
                      to="/users/$userId"
                      params={{ userId: u.id }}
                      className="font-medium hover:underline"
                    >
                      {u.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">{u.email ?? "-"}</TableCell>
                  <TableCell>{u.organizationCount}</TableCell>
                  <TableCell>
                    <Badge
                      variant={u.status === "active" ? "secondary" : "outline"}
                    >
                      {u.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {u.lastSignInAt ? u.lastSignInAt.slice(0, 10) : "-"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {data.items.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("users.none")}</p>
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
