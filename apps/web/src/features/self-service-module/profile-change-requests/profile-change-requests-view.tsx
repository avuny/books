import type { ProfileChangeRequestDto } from "../types.js"

export type ProfileChangeRequestsViewCopy = {
  fields: {
    field: string
    proposedValue: string
    status: string
  }
  fieldLabels: Record<string, string>
  statuses: Record<string, string>
  /** Shown when a sensitive proposed value is masked (null). */
  maskedValue: string
  viewLabel: string
}

export type ProfileChangeRequestsViewProps = {
  copy: ProfileChangeRequestsViewCopy
  requests: ProfileChangeRequestDto[]
  onViewRequest: (profileChangeRequestId: string) => void
}

// Pure view: copy + requests only. The decide action lives on the
// detail view, never in this list.
export function ProfileChangeRequestsView({
  copy,
  requests,
  onViewRequest,
}: ProfileChangeRequestsViewProps) {
  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li
          key={request.id}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {copy.fieldLabels[request.field] ?? request.field}
            </span>
            <span className="text-muted-foreground">
              {copy.statuses[request.status] ?? request.status}
            </span>
          </div>
          <p className="text-muted-foreground">
            {copy.fields.proposedValue}:{" "}
            {request.proposedValue ?? copy.maskedValue}
          </p>
          <button
            type="button"
            onClick={() => onViewRequest(request.id)}
            className="font-medium text-primary underline underline-offset-2"
          >
            {copy.viewLabel}
          </button>
        </li>
      ))}
    </ul>
  )
}
