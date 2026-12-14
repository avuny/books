# Avuny Marketing Website & Payload CMS (`@avuny/landing`)

The public marketing website for Avuny, powered by Next.js App Router and Payload CMS v3 with PostgreSQL, full English (`en`) and Arabic (`ar`, RTL) localization, CMS-driven design tokens, dynamic page builder blocks, draft preview, and SEO metadata/JSON-LD.

---

## Quick Start

### 1. Environment Variables

Copy `.env.example` to `.env` in `apps/landing/` and fill in your values:

```bash
cp apps/landing/.env.example apps/landing/.env
```

Required variables:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URI` | PostgreSQL connection string for Payload CMS (e.g. Neon Postgres). Kept isolated from operational ERP/IMS databases. |
| `PAYLOAD_SECRET` | Secret string used by Payload CMS to sign auth tokens. |
| `NEXT_PUBLIC_SITE_URL` | Canonical public URL of the marketing site (e.g. `https://avuny.com` or `http://localhost:3010`). |
| `PREVIEW_SECRET` | Secret token required by `/api/preview` to enable Next.js Draft Mode. |

### 2. Run the Development Server

From the repository root:

```bash
pnpm --filter @avuny/landing dev
```

- Marketing website (English): `http://localhost:3010/en`
- Marketing website (Arabic / RTL): `http://localhost:3010/ar`
- Payload CMS Admin: `http://localhost:3010/admin`

On first visit to `/admin`, Payload prompts you to create the initial admin user.

### 3. Seed Initial Content (`en` & `ar`)

Populate Payload CMS with the baseline Avuny globals, modules, industries, FAQs, and homepage blocks in both English and Arabic:

```bash
pnpm --filter @avuny/landing seed
```

The seed script (`src/seed/index.ts`) is **idempotent** — running it again updates existing records by `key` / `order` without creating duplicates.

---

## CMS Architecture

### Collections (`src/collections/`)

- **Pages** — Dynamic block-based pages with localized slugs and SEO overrides.
- **Modules** — Core, Business, and Industry modules (`/en/modules`, `/en/modules/[slug]`).
- **Industries** — Supported industries with readiness status, niches, and workflows (`/en/industries`, `/en/industries/[slug]`).
- **Features** — Reusable platform feature highlights.
- **Integrations** — Verified integrations (`/en/integrations`).
- **Testimonials** — Customer quotes (only published entries are shown).
- **FAQs** — Search-friendly questions and answers (`FAQPage` JSON-LD).
- **Articles** — Knowledge base, guides, and blog posts (`/en/resources`, `/en/resources/[slug]`).
- **Media** — Uploaded images and assets with alt text.
- **Users** — CMS administrators.

### Globals (`src/globals/`)

- **SiteSettings** — Site name, tagline, contact email, app login/signup URLs, announcement bar, copyright.
- **DesignSettings** — Light & dark color palettes, gradient presets, typography (`Plus Jakarta Sans`, `Inter`, `IBM Plex Sans Arabic`), layout spacing, radii, button/card styles, and animation presets.
- **HeaderConfig** — Sticky behavior, dropdown navigation, language switcher, theme toggle, CTAs.
- **FooterConfig** — Footer summary, link columns, legal links.
- **HomepageConfig** — Ordered list of page builder blocks for `/[locale]`.
- **DefaultSeo** — Title template, default meta description, Open Graph/Twitter defaults, and Organization JSON-LD details.

### Dynamic Page Builder Blocks (`src/cms/blocks/` & `src/blocks/`)

All 14 blocks support enable/disable toggles, anchor IDs, layout variants, and per-section design overrides:

`hero`, `productShowcase`, `featureGrid`, `moduleGrid`, `industryGrid`, `benefits`, `statistics`, `workflowSteps`, `integrations`, `testimonials`, `pricing`, `faq`, `cta`, `richContent`.

---

## Draft Preview

To preview unpublished drafts from Payload CMS:

- Enable preview: `GET /api/preview?secret=<PREVIEW_SECRET>&locale=en&slug=modules`
- Exit preview: `GET /api/exit-preview?redirect=/en`

Admin, API, and preview routes are excluded from `robots.txt` and `sitemap.xml`.

---

## Verification Commands

Run from the repository root:

```bash
pnpm --filter @avuny/landing typecheck   # TypeScript check
pnpm --filter @avuny/landing lint        # ESLint
pnpm --filter @avuny/landing test        # Vitest unit & parity tests
pnpm --filter @avuny/landing build       # Production Next.js build
```
