import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * #731: the primary button treatment hovered to `bg-primary/80`, an 80% alpha of
 * --primary over the page surface. Measured 4.04:1 against the white label text in
 * light mode, under the 4.5:1 AA floor. The fix is a solid --primary-hover token.
 *
 * These assertions read the real token values out of globals.css so the ratios stay
 * true if the brand color moves, instead of pinning numbers a future edit can drift from.
 */

// vitest runs with the package as cwd (jsdom environment, so import.meta.url is not a file URL).
const here = join(process.cwd(), "src", "styles")
const css = readFileSync(join(here, "globals.css"), "utf8")
const componentsDir = join(here, "..", "components")

/** The `:root` block and the `.dark` block, in that order. */
function block(selector: string): string {
  // Anchor at the start of a line so `:is(.dark *)` and the `:root` inside a media query do not match.
  const anchored = new RegExp(
    `(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{`,
    "m"
  )
  const found = css.match(anchored)
  if (!found || found.index === undefined)
    throw new Error(`missing ${selector} block in globals.css`)
  const open = css.indexOf("{", found.index)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++
    else if (css[i] === "}") {
      depth--
      if (depth === 0) return css.slice(open + 1, i)
    }
  }
  throw new Error(`unterminated ${selector} block`)
}

const rootBlock = block(":root")
const darkBlock = block(".dark")

function token(source: string, name: string): string {
  const match = source.match(new RegExp(`--${name}:\\s*([^;]+);`))
  if (!match) throw new Error(`missing --${name}`)
  return match[1]!.trim()
}

interface Brand {
  l: number
  c: number
  h: number
}

function brand(source: string, fallback?: Brand): Brand {
  const read = (name: string, from?: number): number => {
    const match = source.match(new RegExp(`--brand-${name}:\\s*([0-9.]+);`))
    if (match) return Number(match[1])
    if (from !== undefined) return from
    throw new Error(`missing --brand-${name}`)
  }
  return {
    l: read("l", fallback?.l),
    c: read("c", fallback?.c),
    h: read("h", fallback?.h),
  }
}

const rootBrand = brand(rootBlock)
const darkBrand = brand(darkBlock, rootBrand)

/** Reads a `--primary-hover: oklch(calc(var(--brand-l) +/- n) calc(var(--brand-c) [* n]) var(--brand-h))` token. */
function hoverColor(source: string, base: Brand) {
  const value = token(source, "primary-hover")
  const match = value.match(
    /^oklch\(\s*calc\(\s*var\(--brand-l\)\s*([+-])\s*([0-9.]+)\s*\)\s*(?:calc\(\s*)?var\(--brand-c\)(?:\s*\*\s*([0-9.]+))?\s*\)?\s*var\(--brand-h\)\s*\)$/
  )
  if (!match) throw new Error(`unexpected --primary-hover form: ${value}`)
  const [, sign, delta, chromaScale] = match
  return {
    l: sign === "-" ? base.l - Number(delta) : base.l + Number(delta),
    c: base.c * (chromaScale ? Number(chromaScale) : 1),
    h: base.h,
  }
}

function foreground(source: string): Brand {
  const value = token(source, "primary-foreground")
  const match = value.match(
    /^oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*\)$/
  )
  if (!match) throw new Error(`unexpected --primary-foreground form: ${value}`)
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) }
}

/** oklch -> linear sRGB -> WCAG relative luminance. */
function luminance({ l, c, h }: Brand): number {
  const rad = (h * Math.PI) / 180
  const a = c * Math.cos(rad)
  const b = c * Math.sin(rad)
  const lp = l + 0.3963377774 * a + 0.2158037573 * b
  const mp = l - 0.1055613458 * a - 0.0638541728 * b
  const sp = l - 0.0894841775 * a - 1.291485548 * b
  const l3 = lp ** 3
  const m3 = mp ** 3
  const s3 = sp ** 3
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  const r = clamp(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3)
  const g = clamp(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3)
  const bl = clamp(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3)
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl
}

function contrast(one: Brand, two: Brand): number {
  const a = luminance(one)
  const b = luminance(two)
  const [hi, lo] = a > b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}

const AA_NORMAL_TEXT = 4.5

describe("primary hover token (#731)", () => {
  it.each([
    ["light", rootBlock, rootBrand],
    ["dark", darkBlock, darkBrand],
  ])("keeps %s hover label text at AA", (_mode, source, base) => {
    const ratio = contrast(hoverColor(source, base), foreground(source))
    expect(ratio).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
  })

  it("maps the token into the Tailwind theme", () => {
    expect(css).toMatch(/--color-primary-hover:\s*var\(--primary-hover\);/)
  })

  it("no component hovers the primary treatment through an opacity of --primary", () => {
    const offenders: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) {
          walk(path)
          continue
        }
        if (!/\.tsx?$/.test(entry)) continue
        const text = readFileSync(path, "utf8")
        if (/(?:hover|active):bg-primary\/\d+/.test(text)) offenders.push(path)
      }
    }
    walk(componentsDir)
    expect(offenders).toEqual([])
  })
})
