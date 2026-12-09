import { useEffect, type ReactNode } from "react"
import { Navigate } from "@tanstack/react-router"

import { ApiErrorState } from "@/components/query-error-state"
import LoadingPage from "@workspace/ui/blocks/loading/loading-page"

import { ROUTES } from "@/features/routes"
import { httpStatusOf, isSignedOut } from "./session-error"
import { useAuthenticatedHandler } from "./use-get-user"

/**
 * The one place a protected layout decides whether it may render.
 *
 * It used to be an inline `if (!data?.success) return <Navigate to={ROUTES.auth.index} />` in
 * every layout, which sent a *failed* request to the sign-in page as if the user were signed
 * out: the shell rendered blank, the page never mounted, and nothing reached the console. On a
 * cold local stack the first `/me` races the API and the seeded database waking up, so a direct
 * navigation could be bounced to `/auth/sign-in` while clicking through a warm app worked, and
 * every capture that navigated directly recorded it as an app failure (#1110).
 *
 * Only the server saying "not signed in" may throw the session away. Anything else is a request
 * that failed: say so, leave a trace, and offer the retry.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { data, isLoading, error, refetch } = useAuthenticatedHandler()

  useEffect(() => {
    if (!error) return
    console.error(
      `[session] GET /me failed (${httpStatusOf(error) ?? "no response"})`,
      error
    )
  }, [error])

  if (isLoading) return <LoadingPage />

  if (isSignedOut(error)) return <Navigate to={ROUTES.auth.index} replace />

  if (!data?.success) {
    if (error) {
      return (
        <ApiErrorState
          error={error}
          onRetry={() => void refetch()}
          testId="session-gate"
        />
      )
    }
    return <Navigate to={ROUTES.auth.index} replace />
  }

  return <>{children}</>
}
