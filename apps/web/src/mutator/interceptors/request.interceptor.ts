import { CanceledError } from "axios"
import Cookies from "js-cookie"
import type { InternalAxiosRequestConfig } from "axios"

import { ensureLiveSession } from "../auth/session-guard"
import { currentPathname, isPublicPath } from "../auth/session-notice"
import { tokenStorage } from "../auth/token-storage"
import { API_CONFIG } from "../config"
import i18n from "@/i18n/i18n"
import { defaultLocale, isLocale } from "@avuny/i18n"

/** Methods that commit work. A read is never held up by the session check. */
const MUTATING_METHODS = new Set(["post", "put", "patch", "delete"])

export async function requestInterceptor(config: InternalAxiosRequestConfig) {
  // #1643: record where this request was sent from, so the expiry notice can tell a public page
  // apart from a screen a session can lapse on. Read here, not when the failure lands: by then the
  // guard may already have moved the browser to sign-in.
  ;(
    config as InternalAxiosRequestConfig & { issuedOnPublicRoute?: boolean }
  ).issuedOnPublicRoute = isPublicPath(currentPathname())
  // #1572: a screen running on a warm cache can submit into a session that is already gone, and
  // nothing fails, so nothing is announced. A write is the moment the user can lose typed work, so
  // the session is checked here - before it is sent - and the notice from #1555 is raised when it
  // cannot be revived. Cancelling rather than sending leaves the form's values exactly as they are.
  if (MUTATING_METHODS.has((config.method ?? "").toLowerCase())) {
    const live = await ensureLiveSession()
    if (!live) throw new CanceledError("session expired")
  }

  attachAccessToken(config)

  attachOrganizationId(config)

  attachLanguage(config)

  return config
}

function attachAccessToken(config: InternalAxiosRequestConfig) {
  const existingAuthHeader = (
    typeof config.headers.get === "function"
      ? config.headers.get("Authorization")
      : config.headers.Authorization
  ) as string | undefined

  const hasValidAuthHeader =
    typeof existingAuthHeader === "string" &&
    existingAuthHeader.toLowerCase().startsWith("bearer ") &&
    !existingAuthHeader.includes("undefined") &&
    !existingAuthHeader.includes("null")

  if (hasValidAuthHeader) {
    return
  }

  const token = tokenStorage.getAccessToken()

  if (token) {
    if (typeof config.headers.set === "function") {
      config.headers.set("Authorization", `Bearer ${token}`)
    } else {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
}

function attachOrganizationId(config: InternalAxiosRequestConfig) {
  const organizationId = Cookies.get("selectedOrganizationId")

  if (!organizationId) {
    return
  }

  config.headers[API_CONFIG.headers.organizationId] = organizationId
}

export function attachLanguage(
  config: InternalAxiosRequestConfig
): InternalAxiosRequestConfig {
  const currentLocale = i18n.resolvedLanguage ?? i18n.language

  const locale = isLocale(currentLocale) ? currentLocale : defaultLocale

  config.headers.set(API_CONFIG.headers.language, locale)

  return config
}
