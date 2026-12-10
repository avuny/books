import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { UiLabelsProvider } from "@workspace/ui/providers/ui-labels-provider"

/**
 * Gives the shared dialog and sheet primitives the current locale's close
 * label, so their icon-only close button is announced in the app's language
 * (#1208). It re-renders when the language changes.
 */
export function UiLabelsBridge({ children }: { children: ReactNode }) {
  const { t } = useTranslation("common")
  return (
    <UiLabelsProvider closeLabel={t("actions.close")}>
      {children}
    </UiLabelsProvider>
  )
}
