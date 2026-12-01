# PROGRESS: Avuny Marketing Website & Payload CMS

**Branch:** `feat/landing-payload-cms`  
**Spec:** [SPEC.md](./SPEC.md)  
**Product Reference:** [MODULAR-MULTI-INDUSTRY-PLATFORM.md](../../../docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md)  
**Last Updated:** 2026-11-30 17:45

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
- [x] Build motion primitives (`src/components/Motion.tsx`) with scroll-triggered reveals, staggered grids, and `prefers-reduced-motion` respect
- [x] Build responsive `SiteHeader` (mega/dropdown nav, mobile drawer, language switcher, theme toggle, auth CTAs) & `SiteFooter`
- [x] Build authentic interactive Avuny product/dashboard preview component (`src/components/ProductPreview.tsx`) reflecting Core + Business + Industry modules
- [x] Implement all 14 block components under `src/blocks/` with variant support, RTL-safe logical CSS (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`), and per-section design overrides
- [x] Build `RenderBlocks` engine (`src/blocks/RenderBlocks.tsx`) supporting enable/disable, ordering, and unknown block resilience

## Phase 5: App Router Pages, Dedicated Routes & Draft Preview
- [x] Move & upgrade frontend routes under `src/app/(frontend)/[locale]/` (`layout.tsx`, `page.tsx`, `[...slug]/page.tsx`, `not-found.tsx`)
- [x] Implement dedicated pages: `/[locale]/modules`, `/[locale]/modules/[slug]`, `/[locale]/industries`, `/[locale]/industries/[slug]`, `/[locale]/integrations`, `/[locale]/resources`, `/[locale]/resources/[slug]`
- [x] Implement CMS data-fetching layer (`src/lib/cms.ts`) with Payload Local API, draft mode support, and resilient offline/CI seed fallback
- [x] Implement secured Draft Preview & Exit Preview routes (`/api/preview`, `/api/exit-preview`)

## Phase 6: Technical & CMS-Managed SEO
- [x] Implement `src/lib/seo.ts` (`generateMetadata` builder, canonical URLs, `hreflang` alternates, Open Graph, Twitter/X, robots directives)
- [x] Implement JSON-LD structured data components (`Organization`, `WebSite`, `SoftwareApplication`, `BreadcrumbList`, `FAQPage`)
- [x] Implement dynamic `src/app/sitemap.ts` and `src/app/robots.ts` (excluding `/admin`, `/api`, `/preview`, and draft content)
- [x] Add unit tests for SEO metadata, `hreflang`, and JSON-LD builders (`src/lib/seo.test.ts`, 8/8 passing)

## Phase 7: Authentic Avuny Seed Data (`en` & `ar`)
- [x] Author complete English & Arabic seed data (`src/seed/data.ts`) aligned strictly with `MODULAR-MULTI-INDUSTRY-PLATFORM.md` (no fabricated stats, testimonials, or prices)
- [x] Implement idempotent seed runner (`src/seed/index.ts`) and `pnpm --filter @avuny/landing seed` script (verified against Neon Postgres — `Seed completed successfully.`)
- [x] Add unit tests verifying `en` / `ar` seed completeness and parity (`src/seed/data.test.ts`, 5/5 passing)

## Phase 8: Testing, Build Validation & Final Report
- [x] Run `pnpm --filter @avuny/landing typecheck` (exit 0)
- [x] Run `pnpm --filter @avuny/landing lint` (exit 0)
- [x] Run `pnpm --filter @avuny/landing test` (4/4 files, 19/19 tests passing)
- [x] Run `pnpm --filter @avuny/landing build` (exit 0, 17/17 static pages generated)
- [x] Update `PROGRESS.md` with final verification results and commit

---

## Commit Log
- `71f53b97` — `docs(landing): add marketing website & Payload CMS spec and progress tracker`
- `89113502` — `feat(landing): integrate Payload CMS v3 core, Postgres adapter, and admin routes`
- `c77d8222` — `feat(landing): add Payload collections, globals, and 14 page-builder blocks`
- `f88b553a` — `feat(landing): add CMS-driven design token engine, theme provider, and RTL/reduced-motion CSS`
- `468c9b0d` — `feat(landing): add block components, RenderBlocks engine, CMS data layer, App Router pages, SEO helpers, sitemap, and robots.txt`
