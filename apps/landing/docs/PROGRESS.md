# PROGRESS: Avuny Marketing Website & Payload CMS

**Branch:** `feat/landing-payload-cms`  
**Spec:** [SPEC.md](./SPEC.md)  
**Product Reference:** [MODULAR-MULTI-INDUSTRY-PLATFORM.md](../../../docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md)  
**Last Updated:** 2026-11-30 15:50

> **Rule:** Every completed item must be checked (`[x]`) with verification evidence and committed atomically before moving to the next phase.

---

## Phase 0: Branch, Planning & Architecture Setup
- [x] Create feature branch `feat/landing-payload-cms` from `dev`
- [x] Inspect `apps/landing`, `apps/landing/docs/SPEC.md`, and `docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md`
- [x] Create `apps/landing/docs/PROGRESS.md` and commit baseline docs

## Phase 1: Payload CMS Core Integration & Database Setup
- [x] Install Payload CMS v3 packages (`payload`, `@payloadcms/next`, `@payloadcms/db-postgres`, `@payloadcms/richtext-lexical`, `lucide-react`, `graphql`, `sharp`)
- [x] Update `next.config.ts` with `withPayload` (Next.js server mode for Payload Admin, Draft Preview, and ISR/SSR)
- [x] Update `tsconfig.json` with `@payload-config` path alias and `src/payload-types.ts` support
- [x] Create `src/payload.config.ts` with `en` / `ar` localization, isolated PostgreSQL adapter (`DATABASE_URI`), Lexical editor, and access-controlled admin config
- [x] Create Payload App Router routes under `src/app/(payload)/` (`admin/[[...segments]]`, `api/[...slug]`, `layout.tsx`, `custom.scss`)
- [x] Update `.env.example` with `DATABASE_URI`, `PAYLOAD_SECRET`, `NEXT_PUBLIC_SITE_URL`, `PREVIEW_SECRET`
- [x] Verify `typecheck` passes (`pnpm --filter @avuny/landing typecheck` — exit 0)

## Phase 2: Payload Collections, Globals & Page Builder Blocks
- [x] Create reusable field groups (`seoFields`, `designOverrideFields`, `ctaFields`, `sectionMetaFields`)
- [x] Implement Collections: `Users`, `Media`, `Pages`, `Modules`, `Industries`, `Features`, `Integrations`, `Testimonials`, `FAQs`, `Articles`
- [x] Implement Globals: `SiteSettings`, `DesignSettings`, `HeaderConfig`, `FooterConfig`, `HomepageConfig`, `DefaultSeo`
- [x] Implement all 14 Dynamic Page Builder Blocks (`hero`, `productShowcase`, `featureGrid`, `moduleGrid`, `industryGrid`, `benefits`, `statistics`, `workflowSteps`, `integrations`, `testimonials`, `pricing`, `faq`, `cta`, `richContent`)
- [x] Add access control (published-only public reads, admin-only writes) and revalidation hooks
- [x] Export strongly typed CMS interfaces (`src/types/cms.ts`) and verify `typecheck` (`pnpm --filter @avuny/landing typecheck` — exit 0)

## Phase 3: Design Token & Theme Customization Engine
- [x] Build validated design-token resolver (`src/lib/theme.ts`) mapping `DesignSettings` & per-section overrides to CSS custom properties (light & dark palettes, typography, spacing, radii, shadows, button/card variants)
- [x] Configure self-hosted / zero-network fonts for English & Arabic (`Plus Jakarta Sans` / `Inter` & `IBM Plex Sans Arabic`)
- [x] Implement theme switcher & `prefers-reduced-motion` support in `globals.css` and `ThemeProvider`
- [x] Add unit tests for design-token & override resolution (`src/lib/theme.test.ts`, 3/3 passing, `typecheck` exit 0)

## Phase 4: Frontend Rendering Engine & Premium UI Components
- [ ] Build motion primitives (`src/components/Motion.tsx`) with scroll-triggered reveals, staggered grids, and `prefers-reduced-motion` respect
- [ ] Build responsive `SiteHeader` (mega/dropdown nav, mobile drawer, language switcher, theme toggle, auth CTAs) & `SiteFooter`
- [ ] Build authentic interactive Avuny product/dashboard preview component (`src/components/ProductPreview.tsx`) reflecting Core + Business + Industry modules
- [ ] Implement all 14 block components under `src/blocks/` with variant support, RTL-safe logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`), and per-section design overrides
- [ ] Build `RenderBlocks` engine (`src/blocks/RenderBlocks.tsx`) supporting enable/disable, ordering, and unknown block resilience

## Phase 5: App Router Pages, Dedicated Routes & Draft Preview
- [ ] Move & upgrade frontend routes under `src/app/(frontend)/[locale]/` (`layout.tsx`, `page.tsx`, `[...slug]/page.tsx`, `not-found.tsx`)
- [ ] Implement dedicated pages: `/[locale]/modules`, `/[locale]/modules/[slug]`, `/[locale]/industries`, `/[locale]/industries/[slug]`, `/[locale]/integrations`, `/[locale]/resources`, `/[locale]/resources/[slug]`
- [ ] Implement CMS data-fetching layer (`src/lib/cms.ts`) with Payload Local API, draft mode support, and resilient offline/CI seed fallback
- [ ] Implement secured Draft Preview & Exit Preview routes (`/api/preview`, `/api/exit-preview`)

## Phase 6: Technical & CMS-Managed SEO
- [ ] Implement `src/lib/seo.ts` (`generateMetadata` builder, canonical URLs, `hreflang` alternates, Open Graph, Twitter/X, robots directives)
- [ ] Implement JSON-LD structured data components (`Organization`, `WebSite`, `SoftwareApplication`, `BreadcrumbList`, `FAQPage`)
- [ ] Implement dynamic `src/app/sitemap.ts` and `src/app/robots.ts` (excluding `/admin`, `/api`, `/preview`, and draft content)
- [ ] Add unit tests for SEO metadata, `hreflang`, and JSON-LD builders

## Phase 7: Authentic Avuny Seed Data (`en` & `ar`)
- [ ] Author complete English & Arabic seed data (`src/seed/data.ts`) aligned strictly with `MODULAR-MULTI-INDUSTRY-PLATFORM.md` (no fabricated stats, testimonials, or prices)
- [ ] Implement idempotent seed runner (`src/seed/index.ts`) and `pnpm --filter @avuny/landing seed` script
- [ ] Add unit tests verifying `en` / `ar` seed completeness and parity

## Phase 8: Testing, Build Validation & Final Report
- [ ] Run `pnpm --filter @avuny/landing typecheck`
- [ ] Run `pnpm --filter @avuny/landing lint`
- [ ] Run `pnpm --filter @avuny/landing test`
- [ ] Run `pnpm --filter @avuny/landing build`
- [ ] Update `PROGRESS.md` with final verification results and commit

---

## Commit Log
*(Updated as commits are created)*
