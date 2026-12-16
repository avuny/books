import { AxiosError } from "axios"

import { announceSessionExpired } from "../auth/session-notice"
import { refreshAccessToken } from "../auth/refresh-token"
import { refreshQueue } from "../auth/refresh-queue"
import { tokenStorage } from "../auth/token-storage"
import { API_CONFIG } from "../config"

type RetryableRequest = AxiosError["config"] & {
  _retry?: boolean
}

export async function responseErrorInterceptor(error: AxiosError<any>) {
  const originalRequest = error.config as RetryableRequest

  const shouldRefresh = canRefreshToken(error)

  // #1643: read this before anything clears the token. A 401 on a request that never carried a
  // session is "signed out", not "session expired", and the notice below belongs only to a
  // session that was actually lost. The public landing page asks for the current user on every
  // visit, so without this a first-time visitor is told their session expired.
  const hadSession = carriesSession(originalRequest)

  if (!originalRequest || !shouldRefresh || originalRequest._retry) {
    return Promise.reject(error)
  }

  if (refreshQueue.isRefreshing()) {
    return enqueueRequest(originalRequest)
  }

  originalRequest._retry = true

  refreshQueue.startRefreshing()

  try {
    const newAccessToken = await refreshAccessToken()

    refreshQueue.process(null, newAccessToken)

    setRequestAuthorizationHeader(originalRequest, newAccessToken)

    return retryRequest(originalRequest)
  } catch (refreshError) {
    refreshQueue.process(refreshError)

    tokenStorage.removeAccessToken()

    // #1555: a refresh that cannot succeed is the end of the session, and until this notice the
    // app said nothing at all - the user's next action simply did nothing, and whatever they had
    // typed was still there but looked lost. One notice per expiry, not one per failed request:
    // an expired tab usually has several queries in flight at once. #1643: only when there was a
    // session to end - a signed-out visitor's 401 says nothing to announce.
    if (hadSession) announceSessionExpired()

    return Promise.reject(refreshError)
  } finally {
    refreshQueue.stopRefreshing()
  }
}

/**
 * Whether the failed request went out with a session behind it (#1643).
 *
 * `attachAccessToken` sets the bearer header only when a token exists, so the header is the record
 * of what this request actually sent. The storage read covers a request that skipped that
 * interceptor and carried a header object of its own.
 */
function carriesSession(request?: RetryableRequest): boolean {
  if (!request) return false

  const header = (
    typeof request.headers?.get === "function"
      ? request.headers.get("Authorization")
      : request.headers?.Authorization
  ) as string | undefined

  if (typeof header === "string" && header.toLowerCase().startsWith("bearer ")) {
    return true
  }

  return Boolean(tokenStorage.getAccessToken())
}

function canRefreshToken(error: AxiosError<any>) {
  // those was when using fetch instead of axios, the error response structure is different
  // const status = error.response?.status

  // const code = error.response?.data?.code
  const status = error.response?.status

  const code = error.response?.data?.code
  return (
    status === API_CONFIG.auth.refreshStatusCode &&
    API_CONFIG.auth.refreshErrorCodes.includes(code)
  )
}

function setRequestAuthorizationHeader(
  request: RetryableRequest,
  token: string
) {
  if (!request?.headers) return
  if (typeof request.headers.set === "function") {
    request.headers.set("Authorization", `Bearer ${token}`)
  } else {
    request.headers.Authorization = `Bearer ${token}`
  }
}

function enqueueRequest(originalRequest: RetryableRequest) {
  originalRequest._retry = true

  return new Promise((resolve, reject) => {
    refreshQueue.enqueue({
      resolve: (token: string) => {
        setRequestAuthorizationHeader(originalRequest, token)

        resolve(retryRequest(originalRequest))
      },

      reject,
    })
  })
}

async function retryRequest(request: RetryableRequest) {
  const { AXIOS_INSTANCE } = await import("../axios-instance")

  return AXIOS_INSTANCE(request)
}
