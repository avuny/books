export type ApiValidationIssue = {
  path: (string | number)[]
  code: string
  message: string
}

export type ApiError = {
  code?: string
  message?: string
  issues?: ApiValidationIssue[]
  /** Data the refusal carries for the screen to render, such as the quantities left (#1652). */
  meta?: Record<string, unknown>
}

/** API error code -> localized text, plus a required `fallback`. */
export type ErrorMessageMap = { fallback: string } & Partial<
  Record<string, string>
>

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null

/** Extracts `{ code, message }` from an axios/fetch/orval error of any shape. */
export function parseApiError(error: unknown): ApiError {
  if (!isRecord(error)) return {}
  const response = isRecord(error.response) ? error.response : undefined
  // A bare Error (network failure, thrown bug) carries no API body: its
  // message is not user-facing, so callers fall back to the localized text.
  const body =
    response?.data ??
    error.data ??
    error.body ??
    (error instanceof Error ? undefined : error)
  if (!isRecord(body)) return {}
  const issues = parseValidationIssues(body.errors)
  const baseMessage =
    typeof body.message === "string" ? body.message : undefined
  return {
    code: typeof body.code === "string" ? body.code : undefined,
    meta: isRecord(body.meta) ? body.meta : undefined,
    // A validation refusal must name the field and rule (#1650): the API
    // already sends them in `errors[]`, so surface them in the message
    // every form alert shows instead of a bare "Invalid request data".
    message: issues ? describeIssues(baseMessage, issues) : baseMessage,
    issues,
  }
}

function parseValidationIssues(
  value: unknown
): ApiValidationIssue[] | undefined {
  if (!Array.isArray(value)) return undefined
  const issues = value.flatMap((entry) => {
    if (!isRecord(entry)) return []
    const path = Array.isArray(entry.path)
      ? entry.path.filter(
          (key): key is string | number =>
            typeof key === "string" || typeof key === "number"
        )
      : []
    return [
      {
        path,
        code: typeof entry.code === "string" ? entry.code : "",
        message: typeof entry.message === "string" ? entry.message : "",
      },
    ]
  })
  return issues.length > 0 ? issues : undefined
}

function describeIssues(
  baseMessage: string | undefined,
  issues: ApiValidationIssue[]
): string {
  const named = issues
    .map((issue) => {
      const field = issue.path.length > 0 ? issue.path.join(".") : "request"
      return issue.message ? `${field}: ${issue.message}` : field
    })
    .join("; ")
  return baseMessage ? `${baseMessage} (${named})` : named
}

/**
 * Unwraps the `{ success, data }` envelope. Handles both a mutator that returns
 * the body directly and one that returns `{ data: body, status }`.
 * (Not used by the sign-in feature; kept because it was already in this file.)
 */
export function unwrap<T>(res: unknown): T {
  let body = res
  if (
    isRecord(body) &&
    "status" in body &&
    isRecord(body.data) &&
    "success" in body.data
  ) {
    body = body.data
  }
  if (isRecord(body) && "data" in body) return body.data as T
  throw new Error("Unexpected API response shape")
}

export function resolveErrorMessage(
  error: ApiError | null,
  messages: ErrorMessageMap
): string | null {
  if (!error) return null
  return (
    (error.code && messages[error.code]) || error.message || messages.fallback
  )
}

/**
 * Any mutation error -> the message to show in the form's alert.
 * Returns null when there is no error, so it can be passed straight to `errorMessage`.
 */
export function apiErrorMessage(
  error: unknown,
  messages: ErrorMessageMap
): string | null {
  return error == null
    ? null
    : resolveErrorMessage(parseApiError(error), messages)
}

export const fill = (
  template: string,
  values: Record<string, string | number>
) =>
  template.replace(/\{(\w+)\}/g, (_, k: string) =>
    String(values[k] ?? `{${k}}`)
  )
