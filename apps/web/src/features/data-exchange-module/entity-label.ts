/**
 * Entity and target-field labels ship from the contracts as { en, ar }. Render the session's
 * language, English when there is no Arabic label (or the session is not Arabic).
 */
export const localizedLabel = (
  label: { en: string; ar?: string | null },
  language: string
): string => (language.toLowerCase().startsWith("ar") && label.ar ? label.ar : label.en)
