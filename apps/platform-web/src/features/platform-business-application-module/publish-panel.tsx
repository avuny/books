import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import { Label } from "@workspace/ui/components/label"
import { Textarea } from "@workspace/ui/components/textarea"

type Problem = { path: string; problem: string }

type Props = {
  problems: Problem[] | null
  canPublish: boolean
  busy: boolean
  onValidate: () => void
  onPublish: (reason: string) => void
}

/** Validate against the code catalog, then publish with a reason (audited). */
export function PublishPanel({
  problems,
  canPublish,
  busy,
  onValidate,
  onPublish,
}: Props) {
  const { t } = useTranslation("platform-admin")
  const [reason, setReason] = useState("")
  return (
    <section
      className="space-y-3 rounded-lg border p-4"
      aria-labelledby="ba-publish-title"
    >
      <h2
        id="ba-publish-title"
        className="text-base font-semibold text-foreground"
      >
        {t("businessApplications.publish.title")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t("businessApplications.publish.hint")}
      </p>
      {problems !== null &&
        (problems.length === 0 ? (
          <Alert>
            <AlertDescription>
              {t("businessApplications.publish.valid")}
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="destructive">
            <AlertDescription>
              <ul className="list-disc space-y-1 ps-4">
                {problems.map((p) => (
                  <li key={`${p.path}:${p.problem}`}>
                    <span className="font-mono text-xs">{p.path}</span>{" "}
                    {p.problem}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={busy} onClick={onValidate}>
          {t("businessApplications.publish.validate")}
        </Button>
      </div>
      {canPublish && (
        <div className="space-y-2">
          <Label htmlFor="ba-publish-reason">
            {t("businessApplications.publish.reason")}
          </Label>
          <Textarea
            id="ba-publish-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            disabled={reason.trim() === "" || busy}
            onClick={() => onPublish(reason.trim())}
          >
            {t("businessApplications.publish.submit")}
          </Button>
        </div>
      )}
    </section>
  )
}
