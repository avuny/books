import { createContext, useContext, useMemo, type ReactNode } from "react"

/**
 * Accessible names for controls that the shared primitives render on their
 * own (#1208). `packages/ui` has no i18n hook, so an app passes the strings
 * for its current locale here. Without a provider the English default stays,
 * so apps that do not translate (and existing tests) behave as before.
 */
export interface UiLabels {
  /** Accessible name of the icon-only close button on dialogs and sheets. */
  closeLabel: string
}

const DEFAULT_UI_LABELS: UiLabels = { closeLabel: "Close" }

const UiLabelsContext = createContext<UiLabels>(DEFAULT_UI_LABELS)

export function UiLabelsProvider({
  closeLabel,
  children,
}: Partial<UiLabels> & { children: ReactNode }) {
  const value = useMemo(
    () => ({ closeLabel: closeLabel ?? DEFAULT_UI_LABELS.closeLabel }),
    [closeLabel]
  )
  return (
    <UiLabelsContext.Provider value={value}>
      {children}
    </UiLabelsContext.Provider>
  )
}

export function useUiLabels(): UiLabels {
  return useContext(UiLabelsContext)
}
