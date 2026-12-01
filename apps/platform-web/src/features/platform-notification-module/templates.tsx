import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"
import { Textarea } from "@workspace/ui/components/textarea"

import {
  getPlatformListTemplatesQueryKey,
  usePlatformListNotificationLog,
  usePlatformListTemplates,
  usePlatformPreviewTemplate,
  usePlatformSaveTemplate,
  usePlatformTestSendTemplate,
} from "@/api"
import { useCurrentAdmin } from "@/features/platform-auth-module"

interface Template {
  key: string
  locale: "en" | "ar"
  description: string
  variables: string[]
  subject: string
  body: string
  customized: boolean
}

interface LogEntry {
  id: string
  templateKey: string
  periodKey: string
  locale: string
  recipient: string
  status: "pending" | "sent" | "failed"
  error: string | null
  createdAt: string
}

function TemplateEditor({
  tpl,
  canEdit,
  onDone,
  onError,
}: {
  tpl: Template
  canEdit: boolean
  onDone: (msg: string) => void
  onError: (msg: string) => void
}) {
  const { t } = useTranslation("platform-admin")
  const save = usePlatformSaveTemplate()
  const preview = usePlatformPreviewTemplate()
  const test = usePlatformTestSendTemplate()
  const [subject, setSubject] = useState(tpl.subject)
  const [body, setBody] = useState(tpl.body)
  const [shown, setShown] = useState<{ subject: string; body: string } | null>(
    null
  )
  const fail = (e: unknown) =>
    onError(parseApiError(e).message || t("auth.signIn.genericError"))

  return (
    <div className="space-y-2 rounded-md border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm font-medium">{tpl.key}</span>
        <Badge variant="outline">{tpl.locale}</Badge>
        <Badge variant={tpl.customized ? "secondary" : "outline"}>
          {tpl.customized ? t("templates.customized") : t("templates.starter")}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {tpl.description} {t("templates.variables")}:{" "}
        {tpl.variables.map((v) => `{{${v}}}`).join(" ")}
      </p>
      <div
        className="max-w-2xl space-y-2"
        dir={tpl.locale === "ar" ? "rtl" : "ltr"}
      >
        <Label>{t("templates.subject")}</Label>
        <Input
          value={subject}
          disabled={!canEdit}
          onChange={(e) => setSubject(e.target.value)}
        />
        <Label>{t("templates.body")}</Label>
        <Textarea
          rows={6}
          value={body}
          disabled={!canEdit}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={preview.isPending}
          onClick={async () => {
            try {
              const r = await preview.mutateAsync({
                templateKey: tpl.key,
                locale: tpl.locale,
                data: { subject, body },
              })
              setShown(r.data)
            } catch (e) {
              fail(e)
            }
          }}
        >
          {t("templates.preview")}
        </Button>
        {canEdit && (
          <>
            <Button
              size="sm"
              disabled={save.isPending || !subject.trim() || !body.trim()}
              onClick={async () => {
                try {
                  await save.mutateAsync({
                    templateKey: tpl.key,
                    locale: tpl.locale,
                    data: { subject, body },
                  })
                  onDone(t("templates.saved"))
                } catch (e) {
                  fail(e)
                }
              }}
            >
              {t("templates.save")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={test.isPending}
              onClick={async () => {
                try {
                  const r = await test.mutateAsync({
                    templateKey: tpl.key,
                    locale: tpl.locale,
                  })
                  onDone(`${t("templates.testSent")} ${r.data.sentTo}`)
                } catch (e) {
                  fail(e)
                }
              }}
            >
              {t("templates.sendTest")}
            </Button>
          </>
        )}
      </div>
      {shown && (
        <div
          className="max-w-2xl rounded-md bg-muted p-3 text-sm"
          dir={tpl.locale === "ar" ? "rtl" : "ltr"}
        >
          <p className="font-medium">{shown.subject}</p>
          <p className="whitespace-pre-wrap">{shown.body}</p>
        </div>
      )}
    </div>
  )
}

function NotificationLog() {
  const { t } = useTranslation("platform-admin")
  const q = usePlatformListNotificationLog({})
  if (q.isPending) return <Spinner className="size-4" />
  const items = (q.data?.data.items ?? []) as LogEntry[]
  return (
    <div className="space-y-2">
      <h2 className="text-sm font-medium">{t("templates.logTitle")}</h2>
      {items.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t("templates.logNone")}
        </p>
      )}
      <ul className="space-y-1 text-xs">
        {items.map((l) => (
          <li key={l.id} className="flex flex-wrap gap-2">
            <span>{new Date(l.createdAt).toLocaleString()}</span>
            <span className="font-mono">{l.templateKey}</span>
            <span>{l.periodKey}</span>
            <span>{l.locale}</span>
            <span>{l.recipient}</span>
            <Badge variant={l.status === "failed" ? "destructive" : "outline"}>
              {l.status}
            </Badge>
            {l.error && <span className="text-destructive">{l.error}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Notification templates with live preview and test send, plus the send log (A6-03). */
export function Templates() {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-template")
  const query = usePlatformListTemplates()
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }
  const items = (query.data?.data.items ?? []) as Template[]
  const done = (m: string) => {
    setError(null)
    setMessage(m)
    void queryClient.invalidateQueries({
      queryKey: getPlatformListTemplatesQueryKey(),
    })
  }
  const failed = (m: string) => {
    setMessage(null)
    setError(m)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("templates.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("templates.description")}
        </p>
      </div>
      {message && (
        <Alert>
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {items.map((tpl) => (
        <TemplateEditor
          key={`${tpl.key}:${tpl.locale}:${tpl.subject}:${tpl.body}`}
          tpl={tpl}
          canEdit={canEdit}
          onDone={done}
          onError={failed}
        />
      ))}
      <NotificationLog />
    </div>
  )
}
