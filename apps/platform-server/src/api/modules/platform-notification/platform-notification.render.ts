const VAR = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g
/** `{{#if name}}text{{/if}}`: the text is dropped when the variable renders empty. */
const IF_BLOCK =
  /\{\{#if\s+([A-Za-z][A-Za-z0-9]*)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g
const IF_OPEN = /\{\{#if\s+[A-Za-z][A-Za-z0-9]*\s*\}\}/g
const IF_CLOSE = /\{\{\/if\}\}/g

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

/** A block opened without a close, or closed without an open, would swallow the rest of the text. */
export const unbalancedConditionals = (texts: string[]): boolean => {
  let depth = 0
  for (const t of texts) {
    depth += (t.match(IF_OPEN) ?? []).length
    depth -= (t.match(IF_CLOSE) ?? []).length
    if (depth < 0) return true
  }
  return depth !== 0
}

/**
 * Plain substitution. No code runs, missing values become empty text. An `{{#if}}` block is
 * dropped when its variable is empty, which is how a sentence about an optional value (a billing
 * link nobody has filled in yet) stays a sentence instead of ending at a colon.
 */
export const renderText = (
  text: string,
  vars: Record<string, string>
): string => {
  const blocks = text.replace(IF_BLOCK, (_m, name: string, inner: string) =>
    (vars[name] ?? "") === "" ? "" : inner
  )
  return blocks.replace(VAR, (_m, name: string) => vars[name] ?? "").trimEnd()
}
