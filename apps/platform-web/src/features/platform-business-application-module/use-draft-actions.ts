import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import {
  getPlatformBaGetQueryKey,
  getPlatformBaGetVersionQueryKey,
} from "@/api"

/** Runs a draft mutation, refreshes the application and version, and keeps one error. */
export function useDraftActions(
  applicationId: string,
  versionId: string | null
) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setError(null)
    setBusy(true)
    try {
      await action()
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getPlatformBaGetQueryKey(applicationId),
        }),
        versionId
          ? queryClient.invalidateQueries({
              queryKey: getPlatformBaGetVersionQueryKey(
                applicationId,
                versionId
              ),
            })
          : Promise.resolve(),
      ])
      return true
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { run, error, busy, clearError: () => setError(null) }
}
