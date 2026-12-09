/**
 * SVG is the one accepted media type that can carry code, and LANDING-SPEC 3.2 asks for it
 * "sanitized". This strips everything that can execute or fetch, then checks the result: if a
 * dangerous construct survives the strip the file is refused rather than stored, because a
 * half-sanitized SVG is worse than no SVG.
 *
 * It works on the text with patterns rather than a DOM parser, because the Worker has no DOM and a
 * full parser is a dependency the media path does not need. That is why the output is re-checked
 * afterwards and why anything unexpected fails closed.
 */

/** Elements removed outright: they either execute, embed another document, or fetch a URL. */
const BLOCKED_ELEMENTS = [
  "script",
  "foreignobject",
  "iframe",
  "embed",
  "object",
  "handler",
  "listener",
  "audio",
  "video",
]

/** Attributes that can carry script or an external fetch. */
const BLOCKED_ATTRIBUTE = /^(on[a-z]+|style|href|xlink:href|src|action|formaction)$/i

const dangerousUrl = /(javascript|vbscript|data:text\/html|expression\s*\()/i

const stripElement = (svg: string, name: string): string => {
  const paired = new RegExp(`<${name}\\b[\\s\\S]*?</${name}\\s*>`, "gi")
  const selfClosing = new RegExp(`<${name}\\b[^>]*/>`, "gi")
  const unclosed = new RegExp(`<${name}\\b[^>]*>`, "gi")
  return svg.replace(paired, "").replace(selfClosing, "").replace(unclosed, "")
}

/** Drops an attribute and its value, leaving the rest of the tag untouched. */
const stripAttribute = (svg: string, name: string): string => {
  const quoted = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "gi")
  const bare = new RegExp(`\\s${name}\\s*=\\s*[^\\s>]+`, "gi")
  return svg.replace(quoted, "").replace(bare, "")
}

/** A fragment reference (`#icon`) stays; anything that points elsewhere goes. */
const stripExternalHrefs = (svg: string): string => {
  const href = /\s(xlink:href|href)\s*=\s*("([^"]*)"|'([^']*)')/gi
  return svg.replace(href, (match, _name: string, _raw: string, dq?: string, sq?: string) => {
    const value = (dq ?? sq ?? "").trim()
    return value.startsWith("#") ? match : ""
  })
}

const stillDangerous = (svg: string): boolean => {
  const lowered = svg.toLowerCase()
  if (BLOCKED_ELEMENTS.some((name) => lowered.includes(`<${name}`))) return true
  if (/\son[a-z]+\s*=/i.test(svg)) return true
  if (dangerousUrl.test(svg)) return true
  if (/<\s*(!doctype|!entity)/i.test(svg)) return true
  if (/\s(xlink:href|href)\s*=\s*["'](?!#)/i.test(svg)) return true
  return false
}

/**
 * Returns the sanitized SVG, or null when the file cannot be made safe by stripping. Null means
 * refuse the upload; the caller turns it into MEDIA_TYPE_UNSUPPORTED with the reason.
 */
export const sanitizeSvg = (source: string): string | null => {
  let svg = source
  for (const name of BLOCKED_ELEMENTS) svg = stripElement(svg, name)
  // Comments can hide markup from a naive reader and are not needed in an image.
  svg = svg.replace(/<!--[\s\S]*?-->/g, "")
  for (const attribute of ["onload", "onerror", "onclick", "style", "src", "action"])
    svg = stripAttribute(svg, attribute)
  svg = svg.replace(/\son[a-z]+\s*=\s*("([^"]*)"|'([^']*)'|[^\s>]+)/gi, "")
  svg = stripExternalHrefs(svg)
  if (!/<svg\b/i.test(svg)) return null
  if (stillDangerous(svg)) return null
  return svg
}
