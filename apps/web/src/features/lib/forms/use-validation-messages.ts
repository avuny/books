import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import {
  VALIDATION_COPY_KEYS,
  type ValidationMessageMap,
} from "./validation-messages"

/**
 * The localized validation copy a resolver needs (#1548). Containers call this and pass the result
 * down as a prop, so the forms stay pure and the sentences live in the `organization` namespace.
 */
export function useValidationMessages(): ValidationMessageMap {
  const { t } = useTranslation("organization")

  return useMemo(() => {
    const map: ValidationMessageMap = { default: t("validation.invalid") }
    for (const [code, key] of Object.entries(VALIDATION_COPY_KEYS)) {
      map[code] = t(key as never)
    }
    return map
  }, [t])
}
