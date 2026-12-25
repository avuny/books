import { AxiosError } from "axios"

import { announceSessionExpired } from "../auth/session-notice"
import {
  announceUpgradeRequired,
  isSubscriptionRestricted,
} from "../auth/upgrade-notice"
import { refreshAccessToken } from "../auth/refresh-token"
import { refreshQueue } from "../auth/refresh-queue"
import { tokenStorage } from "../auth/token-storage"
import { API_CONFIG } from "../config"

type RetryableRequest = AxiosError["config"] & {
  _retry?: boolean
  issuedOnPublicRoute?: boolean
}

export async function responseErrorInterceptor(error: AxiosError<any>) {
  // A restricted write is a refusal with a fix the customer can buy (#2140). Announce it before
  // anything else looks at the status: it is not a session problem and must not be retried.
  if (isSubscriptionRestricted(error)) {
    announceUpgradeRequired(error)
    return Promise.reject(error)
  }

  const originalRequest = error.config as RetryableRequest

  const shouldRefresh = canRefreshToken(error)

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
    // an expired tab usually has several queries in flight at once. #1643: a request sent from a
    // public page belongs to someone who was not signed in, and says nothing to announce.
    announceSessionExpired({
      issuedOnPublicRoute: originalRequest.issuedOnPublicRoute,
      requestUrl: originalRequest.url,
    })

    return Promise.reject(refreshError)
  } finally {
    refreshQueue.stopRefreshing()
  }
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
