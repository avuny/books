const VAR = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g

/** Names used in the text, in order, without repeats. */
export const usedVariables = (text: string): string[] => {
  const out = new Set<string>()
  for (const m of text.matchAll(VAR)) out.add(m[1]!)
  return [...out]
}

/** Variables that are not on the allowed list. Empty means the text is valid. */
export const unknownVariables = (
  texts: string[],
  allowed: readonly string[]
): string[] => {
  const bad = new Set<string>()
  for (const t of texts)
    for (const v of usedVariables(t)) if (!allowed.includes(v)) bad.add(v)
  return [...bad]
}

/** Plain substitution. No code runs, missing values become empty text. */
export const renderText = (
  text: string,
  vars: Record<string, string>
): string => text.replace(VAR, (_m, name: string) => vars[name] ?? "")
