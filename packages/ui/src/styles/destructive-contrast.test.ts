import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * #843: destructive text on the destructive tints failed WCAG AA in both themes (light badge
 * 4.17:1, hover 3.40:1; dark badge 4.43:1, hover 3.70:1), and white on the dark-mode destructive
 * fill was 3.00:1. The fix is the treatment the owner picked: destructive action controls are solid
 * with their own label colour, and tinted labels keep a tint with a darker text token and a capped
 * hover tint.
 *
 * These assertions read the real tokens out of globals.css and composite the real alpha over the
 * surface each element sits on, so the ratios stay true if the brand hue or a token moves instead of
 * pinning numbers a later edit can drift from. Same method and helpers as
 * `primary-hover-contrast.test.ts`.
 */

const here = join(process.cwd(), "src", "styles")
const css = readFileSync(join(here, "globals.css"), "utf8")

function block(selector: string): string {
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

/** A token from the block, falling back to `:root` for values the dark block inherits. */
function token(source: string, name: string): string {
  const match =
    source.match(new RegExp(`--${name}:\\s*([^;]+);`)) ??
    rootBlock.match(new RegExp(`--${name}:\\s*([^;]+);`))
  if (!match) throw new Error(`missing --${name}`)
  return match[1]!.trim()
}

/** Follow `var(--x)` references, which the neutral tokens use for the hue. */
function resolve(source: string, value: string, depth = 0): string {
  if (depth > 5) return value
  return value.replace(/var\(--([a-z0-9-]+)\)/g, (_, name: string) =>
    resolve(source, token(source, name), depth + 1)
  )
}

interface Oklch {
  l: number
  c: number
  h: number
}

function oklch(source: string, name: string): Oklch {
  const value = resolve(source, token(source, name))
  const match = value.match(/oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*\)/)
  if (!match) throw new Error(`unexpected --${name} form: ${value}`)
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) }
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))

/** oklch -> gamma-encoded sRGB, which is the space CSS alpha composites in. */
function srgb({ l, c, h }: Oklch): [number, number, number] {
  const rad = (h * Math.PI) / 180
  const a = c * Math.cos(rad)
  const b = c * Math.sin(rad)
  const lp = l + 0.3963377774 * a + 0.2158037573 * b
  const mp = l - 0.1055613458 * a - 0.0638541728 * b
  const sp = l - 0.0894841775 * a - 1.291485548 * b
  const l3 = lp ** 3
  const m3 = mp ** 3
  const s3 = sp ** 3
  const linear = [
    clamp(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    clamp(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    clamp(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  ]
  return linear.map((x) =>
    x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055
  ) as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (x: number) =>
    x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

function contrast(
  one: [number, number, number],
  two: [number, number, number]
): number {
  const a = luminance(one)
  const b = luminance(two)
  const [hi, lo] = a > b ? [a, b] : [b, a]
  return (hi + 0.05) / (lo + 0.05)
}

/** Composite `fg` at `alpha` over `bg`, the way the browser paints a `/10` tint. */
function over(
  fg: [number, number, number],
  alpha: number,
  bg: [number, number, number]
): [number, number, number] {
  return fg.map((c, i) => clamp(alpha * c + (1 - alpha) * bg[i]!)) as [
    number,
    number,
    number,
  ]
}

const AA_NORMAL_TEXT = 4.5

/** The tints the components actually use; guarded against drift below. */
const TINTS = {
  light: { rest: 0.1, hover: 0.15 },
  dark: { rest: 0.2, hover: 0.25 },
} as const

const themes = [
  ["light", rootBlock, TINTS.light],
  ["dark", darkBlock, TINTS.dark],
] as const

describe("destructive treatment contrast (#843)", () => {
  it.each(themes)(
    "keeps %s solid destructive labels at AA, resting and hovered",
    (_mode, source) => {
      const fill = srgb(oklch(source, "destructive"))
      const hover = srgb(oklch(source, "destructive-hover"))
      const label = srgb(oklch(source, "destructive-foreground"))
      expect(contrast(label, fill)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
      expect(contrast(label, hover)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
    }
  )

  it.each(themes)(
    "keeps %s tinted destructive labels at AA on every surface and both tints",
    (_mode, source, tints) => {
      const fill = srgb(oklch(source, "destructive"))
      const text = srgb(oklch(source, "destructive-text"))
      const card = srgb(oklch(source, "card"))
      const page = srgb(oklch(source, "background"))
      const muted = srgb(oklch(source, "muted"))
      const popover = srgb(oklch(source, "popover"))
      for (const surface of [card, page, muted, popover])
        for (const alpha of [tints.rest, tints.hover])
          expect(
            contrast(text, over(fill, alpha, surface))
          ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
    }
  )

  it.each(themes)(
    "keeps %s destructive labels legible on an untinted surface",
    (_mode, source) => {
      const text = srgb(oklch(source, "destructive-text"))
      expect(
        contrast(text, srgb(oklch(source, "card")))
      ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
      expect(
        contrast(text, srgb(oklch(source, "popover")))
      ).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
    }
  )

  it("maps the tokens into the Tailwind theme", () => {
    for (const name of [
      "destructive-foreground",
      "destructive-hover",
      "destructive-text",
    ])
      expect(css).toMatch(new RegExp(`--color-${name}:\\s*var\\(--${name}\\);`))
  })

  it("keeps the components on the tokens", () => {
    const read = (file: string) =>
      readFileSync(join(here, "..", "components", file), "utf8")
    // Action controls are solid; they never tint through an opacity of --destructive.
    for (const file of ["button.tsx", "bubble.tsx"])
      expect(read(file)).not.toMatch(
        /bg-destructive\/(?:\d+)[^"]*text-destructive/
      )
    expect(read("button.tsx")).toContain(
      "bg-destructive text-destructive-foreground hover:bg-destructive-hover"
    )
    // The tinted label keeps a tint, a darker text token and a capped hover tint.
    expect(read("badge.tsx")).toContain("text-destructive-text")
    expect(read("badge.tsx")).toContain("[a]:hover:bg-destructive/15")
    expect(read("badge.tsx")).toContain("dark:[a]:hover:bg-destructive/25")
    // Menu items are action controls too.
    for (const file of ["dropdown-menu.tsx", "context-menu.tsx", "menubar.tsx"])
      expect(read(file)).toContain(
        "data-[variant=destructive]:focus:bg-destructive data-[variant=destructive]:focus:text-destructive-foreground"
      )
    // No component reduces destructive text through an alpha any more.
    expect(read("attachment.tsx")).not.toContain("text-destructive/80")
  })
})
