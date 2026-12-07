import { z } from "@avuny/zod"
import { LocalizedTextSchema } from "./site.js"

/**
 * Typed landing blocks (landing spec 3.3, A8-01c). Every block is a schema, not a bag of fields: the
 * renderer receives exactly the type it validates here, and a block whose data does not match its
 * type is refused on write instead of reaching a build.
 *
 * Two rules run through all of them:
 *
 * - Every object is `.strict()`, so an unknown key fails. That is what keeps a hand-typed price out of
 *   a `pricing` block (LR5): the key has nowhere to live, and the numbers come from published plan
 *   versions at snapshot time.
 * - A localized field may be empty here. "Every enabled locale has text" is publish validation
 *   (LR1); the editor has to be able to save a half-written block.
 */

/** An internal path, an in-page anchor, an https URL, or mailto/tel. Checked fully at publish (LR3). */
export const SiteHrefSchema = z
  .string()
  .max(2048)
  .refine(
    (value) =>
      // A single leading slash is an internal path; a double one is protocol-relative, i.e. external.
      (value.startsWith("/") && !value.startsWith("//")) ||
      value.startsWith("#") ||
      /^https:\/\//i.test(value) ||
      /^mailto:/i.test(value) ||
      /^tel:/i.test(value),
    { message: "must be an internal path, an anchor, an https URL, mailto: or tel:" }
  )

export type SiteHref = z.infer<typeof SiteHrefSchema>

export const SiteCtaSchema = z
  .object({
    label: LocalizedTextSchema,
    target: SiteHrefSchema,
  })
  .strict()

export type SiteCta = z.infer<typeof SiteCtaSchema>

/** A row in the media library, referenced by id so a replaced image changes everywhere it is used. */
const MediaIdSchema = z.string().uuid()

const KeySchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_.]*$/, {
    message: "must be a lowercase dotted key such as inventory.stock_movements",
  })

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "must be a date, YYYY-MM-DD" })

/* ---------- hero ---------- */

export const HeroBlockSchema = z
  .object({
    headline: LocalizedTextSchema,
    subheadline: LocalizedTextSchema,
    primaryCta: SiteCtaSchema.nullable(),
    secondaryCta: SiteCtaSchema.nullable(),
    /** Hero image or product screenshot from the media library. */
    mediaId: MediaIdSchema.nullable(),
    badges: z.array(LocalizedTextSchema).max(4),
  })
  .strict()

export type HeroBlock = z.infer<typeof HeroBlockSchema>

/* ---------- logo_strip ---------- */

export const LogoStripBlockSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            mediaId: MediaIdSchema,
            name: LocalizedTextSchema,
          })
          .strict()
      )
      .max(12),
  })
  .strict()

export type LogoStripBlock = z.infer<typeof LogoStripBlockSchema>

/* ---------- feature_grid ---------- */

export const FeatureGridBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    items: z
      .array(
        z
          .object({
            /** Icon name the landing maps to a component; not a URL. */
            iconKey: z.string().min(1).max(64),
            title: LocalizedTextSchema,
            text: LocalizedTextSchema,
          })
          .strict()
      )
      .max(12),
  })
  .strict()

export type FeatureGridBlock = z.infer<typeof FeatureGridBlockSchema>

/* ---------- module_showcase ---------- */

export const ModuleShowcaseBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    tabs: z
      .array(
        z
          .object({
            /** Catalog module key, so the tab can show a plan badge from the published plan data. */
            moduleKey: KeySchema,
            title: LocalizedTextSchema,
            text: LocalizedTextSchema,
            mediaId: MediaIdSchema.nullable(),
            bullets: z.array(LocalizedTextSchema).max(6),
          })
          .strict()
      )
      .max(8),
  })
  .strict()

export type ModuleShowcaseBlock = z.infer<typeof ModuleShowcaseBlockSchema>

/* ---------- steps ---------- */

export const StepsBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    items: z
      .array(
        z
          .object({
            title: LocalizedTextSchema,
            text: LocalizedTextSchema,
          })
          .strict()
      )
      .max(6),
  })
  .strict()

export type StepsBlock = z.infer<typeof StepsBlockSchema>

/* ---------- stats ---------- */

export const StatsBlockSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            /** The figure as it is written, e.g. "12,400" or "99.9%". Never computed here. */
            value: z.string().min(1).max(16),
            label: LocalizedTextSchema,
            /** The date the number was true, so a stale figure is visible rather than implied. */
            asOf: IsoDateSchema,
          })
          .strict()
      )
      .max(6),
  })
  .strict()

export type StatsBlock = z.infer<typeof StatsBlockSchema>

/* ---------- pricing ---------- */

/**
 * The pricing block carries headings and switches only. There is deliberately no field for a price, a
 * currency amount or a plan list: those come from published plan versions when the snapshot is built
 * (LR5), which is also why this schema is strict.
 */
export const PricingBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    notes: LocalizedTextSchema,
    showIntervalToggle: z.boolean(),
    defaultInterval: z.enum(["month", "year"]),
  })
  .strict()

export type PricingBlock = z.infer<typeof PricingBlockSchema>

/* ---------- comparison_table ---------- */

export const ComparisonTableBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    notes: LocalizedTextSchema,
    /** Group headings in display order. Empty means the order of `site_matrix_rows`. */
    groupOrder: z.array(z.string().min(1).max(64)).max(24),
  })
  .strict()

export type ComparisonTableBlock = z.infer<typeof ComparisonTableBlockSchema>

/* ---------- faq ---------- */

export const FaqBlockSchema = z
  .object({
    heading: LocalizedTextSchema,
    items: z
      .array(
        z
          .object({
            question: LocalizedTextSchema,
            answer: LocalizedTextSchema,
          })
          .strict()
      )
      .max(20),
  })
  .strict()

export type FaqBlock = z.infer<typeof FaqBlockSchema>

/* ---------- testimonial ---------- */

export const TestimonialBlockSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            quote: LocalizedTextSchema,
            name: z.string().min(1).max(120),
            role: LocalizedTextSchema,
            mediaId: MediaIdSchema.nullable(),
          })
          .strict()
      )
      .max(6),
  })
  .strict()

export type TestimonialBlock = z.infer<typeof TestimonialBlockSchema>

/* ---------- cta_banner ---------- */

export const CtaBannerBlockSchema = z
  .object({
    headline: LocalizedTextSchema,
    text: LocalizedTextSchema,
    cta: SiteCtaSchema.nullable(),
  })
  .strict()

export type CtaBannerBlock = z.infer<typeof CtaBannerBlockSchema>

/* ---------- rich_text ---------- */

/**
 * Restricted formatting for legal pages, stored as structure rather than a markup string the renderer
 * would have to trust: paragraphs and bullet lists of spans, and a span can be bold or a link. There
 * is no way to express a heading level, a script, a style or raw HTML, so nothing has to be sanitized
 * at render time.
 */
export const RichTextSpanSchema = z
  .object({
    text: z.string().max(2000),
    bold: z.boolean(),
    href: SiteHrefSchema.nullable(),
  })
  .strict()

export type RichTextSpan = z.infer<typeof RichTextSpanSchema>

const RichTextParagraphSchema = z
  .object({
    kind: z.literal("paragraph"),
    spans: z.array(RichTextSpanSchema).max(200),
  })
  .strict()

const RichTextListSchema = z
  .object({
    kind: z.literal("bullets"),
    items: z
      .array(z.object({ spans: z.array(RichTextSpanSchema).max(200) }).strict())
      .max(100),
  })
  .strict()

export const RichTextBlockSchema = z
  .object({
    blocks: z
      .array(z.discriminatedUnion("kind", [RichTextParagraphSchema, RichTextListSchema]))
      .max(300),
  })
  .strict()

export type RichTextBlock = z.infer<typeof RichTextBlockSchema>

/* ---------- registry ---------- */

/** One schema per block type. The keys are the `site_blocks.type` values. */
export const SITE_BLOCK_SCHEMAS = {
  hero: HeroBlockSchema,
  logo_strip: LogoStripBlockSchema,
  feature_grid: FeatureGridBlockSchema,
  module_showcase: ModuleShowcaseBlockSchema,
  steps: StepsBlockSchema,
  stats: StatsBlockSchema,
  pricing: PricingBlockSchema,
  comparison_table: ComparisonTableBlockSchema,
  faq: FaqBlockSchema,
  testimonial: TestimonialBlockSchema,
  cta_banner: CtaBannerBlockSchema,
  rich_text: RichTextBlockSchema,
} as const

/**
 * A blank but valid document for every type, so "add a block" creates something the editor can open
 * instead of a document the schema refuses. Empty localized strings are legal here; LR1 fills them
 * before publish.
 */
export const SITE_BLOCK_DEFAULTS = {
  hero: {
    headline: {},
    subheadline: {},
    primaryCta: null,
    secondaryCta: null,
    mediaId: null,
    badges: [],
  },
  logo_strip: { items: [] },
  feature_grid: { heading: {}, items: [] },
  module_showcase: { heading: {}, tabs: [] },
  steps: { heading: {}, items: [] },
  stats: { items: [] },
  pricing: {
    heading: {},
    notes: {},
    showIntervalToggle: true,
    defaultInterval: "month",
  },
  comparison_table: { heading: {}, notes: {}, groupOrder: [] },
  faq: { heading: {}, items: [] },
  testimonial: { items: [] },
  cta_banner: { headline: {}, text: {}, cta: null },
  rich_text: { blocks: [] },
} as const satisfies Record<SiteBlockType, unknown>

export type SiteBlockType = keyof typeof SITE_BLOCK_SCHEMAS

export const SITE_BLOCK_TYPES = Object.keys(
  SITE_BLOCK_SCHEMAS
) as readonly SiteBlockType[]

export function isSiteBlockType(value: string): value is SiteBlockType {
  return Object.prototype.hasOwnProperty.call(SITE_BLOCK_SCHEMAS, value)
}

export type SiteBlockDataOf<T extends SiteBlockType> = z.infer<
  (typeof SITE_BLOCK_SCHEMAS)[T]
>

export type SiteBlockData = {
  [T in SiteBlockType]: { type: T; data: SiteBlockDataOf<T> }
}[SiteBlockType]

export type SiteBlockParseResult =
  | { ok: true; type: SiteBlockType; data: unknown }
  | { ok: false; type: string; issues: string[] }

/**
 * Validate a block's stored `data` against the schema for its type. Returns the issues instead of
 * throwing so a route can answer with the field paths, and so an unknown type is a clean refusal
 * rather than a crash.
 */
export function parseSiteBlockData(
  type: string,
  data: unknown
): SiteBlockParseResult {
  if (!isSiteBlockType(type)) {
    return {
      ok: false,
      type,
      issues: [`unknown block type "${type}"`],
    }
  }
  const result = SITE_BLOCK_SCHEMAS[type].safeParse(data)
  if (result.success) return { ok: true, type, data: result.data }
  return {
    ok: false,
    type,
    issues: result.error.issues.map(
      (issue) =>
        `${issue.path.length > 0 ? issue.path.join(".") : "(root)"}: ${issue.message}`
    ),
  }
}
