import { FileArchive } from "lucide-react"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"

export type AttachmentsArchiveViewCopy = {
  title: string
  intro: string
  run: string
  running: string
}

type Props = {
  copy: AttachmentsArchiveViewCopy
  busy: boolean
  /** Already-translated one-line state: summary, "done" or "none". */
  status: string | null
  error: string | null
  onRun: () => void
}

/** Pure view: already-translated copy in, one callback out. */
export function AttachmentsArchiveView({
  copy,
  busy,
  status,
  error,
  onRun,
}: Props) {
  return (
    <Card className="mt-6 max-w-2xl" data-testid="attachments-archive">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileArchive
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          {copy.title}
        </CardTitle>
        <CardDescription>{copy.intro}</CardDescription>
      </CardHeader>
      {error || status ? (
        <CardContent className="flex flex-col gap-3">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          {status ? (
            <p className="text-sm text-muted-foreground" role="status">
              {status}
            </p>
          ) : null}
        </CardContent>
      ) : null}
      <CardFooter className="justify-end border-t bg-muted/50">
        <Button size="lg" loading={busy} onClick={onRun}>
          {busy ? copy.running : copy.run}
        </Button>
      </CardFooter>
    </Card>
  )
}
