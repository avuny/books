import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

/**
 * A dialog caller's width has to be asked for at the breakpoint the primitive sets (#2199).
 *
 * `DialogContent` carries `sm:max-w-sm` in its base classes, so an un-prefixed `max-w-*` from a
 * caller loses at every width at or above `sm`: the class sits in the markup, the dialog ignores it,
 * and it renders 384px wide. The vendor bill create dialog carried `max-w-3xl` that way for as long
 * as it existed, which is why its six-column line table clipped a column people type into (#2194).
 *
 * The base width is a deliberate default for the other 133 callers, so the cure is the prefix at the
 * call site, not a change to the primitive. This test is what keeps a new call site from walking into
 * the same trap: it reads every `.tsx` under `src/`, pulls the `className` off each `<DialogContent`,
 * and fails on any `max-w-*` token that is not written behind a breakpoint.
 *
 * It lives here rather than beside the component because it needs `node:fs`, and the app's tsconfig
 * has no Node types by design - the same reason `scripts/capture-coverage.ts` is a separate CLI.
 */

const HERE = dirname(fileURLToPath(import.meta.url))
const SRC = resolve(HERE, "../src")

/** Every `.tsx` under `src/`, so a caller in any feature folder is in scope. */
function tsxFiles(dir: string = SRC): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) found.push(...tsxFiles(full))
    else if (entry.isFile() && entry.name.endsWith(".tsx")) found.push(full)
  }
  return found
}

/**
 * The text of each `<DialogContent ...>` opening tag.
 *
 * Scanned rather than regexed because an attribute can hold `>` (a comparison, an arrow function)
 * inside braces or quotes, and a lazy regex stops at the first one.
 */
function dialogContentTags(source: string): { tag: string; index: number }[] {
  const tags: { tag: string; index: number }[] = []
  const marker = "<DialogContent"
  let from = 0
  for (;;) {
    const start = source.indexOf(marker, from)
    if (start === -1) break
    let depth = 0
    let quote: string | null = null
    let end = -1
    for (let i = start + marker.length; i < source.length; i++) {
      const ch = source[i]
      if (quote) {
        if (ch === "\\") i++
        else if (ch === quote) quote = null
        continue
      }
      if (ch === '"' || ch === "'" || ch === "`") quote = ch
      else if (ch === "{") depth++
      else if (ch === "}") depth--
      else if (ch === ">" && depth === 0) {
        end = i
        break
      }
    }
    if (end === -1) break
    tags.push({ tag: source.slice(start, end + 1), index: start })
    from = end + 1
  }
  return tags
}

/** The class strings a caller hands the dialog: plain strings, template literals, or inside `cn(...)`. */
function classStrings(tag: string): string[] {
  const at = tag.indexOf("className=")
  if (at === -1) return []
  const expression = tag.slice(at + "className=".length)
  const strings: string[] = []
  const literal = /"([^"]*)"|'([^']*)'|`([^`]*)`/g
  let match: RegExpExecArray | null
  while ((match = literal.exec(expression))) {
    strings.push(match[1] ?? match[2] ?? match[3] ?? "")
  }
  return strings
}

const BREAKPOINT_PREFIX = /^(sm|md|lg|xl|2xl):/

/** `max-w-*` tokens a caller wrote without a breakpoint - each one is a width that never applies. */
export function unprefixedMaxWidths(source: string): string[] {
  const offenders: string[] = []
  for (const { tag } of dialogContentTags(source)) {
    for (const classes of classStrings(tag)) {
      for (const token of classes.split(/\s+/)) {
        if (!token.startsWith("max-w-")) continue
        if (BREAKPOINT_PREFIX.test(token)) continue
        offenders.push(token)
      }
    }
  }
  return offenders
}

describe("DialogContent callers ask for their width at the primitive's breakpoint (#2199)", () => {
  it("reads the callers at all", () => {
    const files = tsxFiles()
    expect(files.length).toBeGreaterThan(50)
    const withDialog = files.filter((file) =>
      readFileSync(file, "utf8").includes("<DialogContent")
    )
    // A walk that found nothing would make the assertion below pass for the wrong reason.
    expect(withDialog.length).toBeGreaterThan(20)
  })

  it("has no caller passing an un-prefixed max-w-*", () => {
    const offenders: string[] = []
    for (const file of tsxFiles()) {
      const source = readFileSync(file, "utf8")
      for (const token of unprefixedMaxWidths(source)) {
        const line = source.slice(0, source.indexOf("<DialogContent")).split("\n").length
        offenders.push(`${file.slice(SRC.length + 1)}:${line} passes ${token}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it("bites on the shape that caused the defect", () => {
    const broken = `
      <Dialog open>
        <DialogContent className="max-w-3xl">
          <p>body</p>
        </DialogContent>
      </Dialog>
    `
    expect(unprefixedMaxWidths(broken)).toEqual(["max-w-3xl"])

    const cured = `
      <Dialog open>
        <DialogContent className="sm:max-w-3xl">
          <p>body</p>
        </DialogContent>
      </Dialog>
    `
    expect(unprefixedMaxWidths(cured)).toEqual([])

    // A width inside cn(...) or a conditional is the same trap, and has to be caught too.
    const conditional = `
      <DialogContent className={cn("p-4", wide && "max-w-5xl")}>
        <p>body</p>
      </DialogContent>
    `
    expect(unprefixedMaxWidths(conditional)).toEqual(["max-w-5xl"])

    // An attribute holding ">" must not end the tag early and hide the className behind it.
    const arrow = `
      <DialogContent onOpenChange={(open) => !open && close()} className="max-w-2xl">
        <p>body</p>
      </DialogContent>
    `
    expect(unprefixedMaxWidths(arrow)).toEqual(["max-w-2xl"])
  })
})
