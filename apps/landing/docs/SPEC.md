# SPEC: Avuny Marketing Website & Payload CMS

## 1. Objective

Design and implement a premium, modern, responsive, animated, and SEO-optimized marketing website for Avuny.

The website must accurately communicate Avuny's modular, multi-industry business platform and provide a flexible marketing infrastructure that can grow with the product.

**Core requirement:** The website must be fully CMS-driven using Payload CMS. Marketing content, page structure, visual identity, layouts, colors, positioning, and SEO settings must be configurable through the CMS without modifying frontend code.

## 2. Product & Repository Analysis

Before implementation:

- Read and understand `docs/i docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md` (verify the actual file path).
- Understand Avuny's vision, modules, industries, capabilities, target customers, and differentiators.
- Analyze the existing repository, monorepo structure, applications, packages, frontend architecture, styling, internationalization, database, APIs, deployment, and coding conventions.
- Inspect existing `AGENTS.md` and project-specific instructions.
- Reuse existing infrastructure and components where appropriate.

Determine the appropriate Payload CMS integration based on the actual architecture and deployment constraints. Do not blindly assume Next.js or introduce unnecessary architectural changes.

Keep the marketing CMS independent from operational ERP/IMS business data.

## 3. Design & User Experience

**Visual reference:** https://dribbble.com/shots/27231791-Finance-SaaS-Landing-Page

Use the reference as design inspiration, not as a template.

Create an original, premium SaaS experience featuring:

- Sophisticated dark/light visual compositions.
- Strong typography and visual hierarchy.
- Refined colors, gradients, borders, and shadows.
- Beautiful product previews and dashboard visualizations.
- Balanced whitespace and modern layouts.
- Subtle animations and interactive elements.
- Consistent visual identity throughout the website.

Avoid generic SaaS templates, excessive gradients, repetitive card layouts, unnecessary glassmorphism, and distracting animations.

The result should look like a professionally designed, established SaaS product.

## 4. Landing Page Structure

Build a complete landing page based on Avuny's actual capabilities. Adapt section order and presentation to create a coherent conversion journey.

Expected sections:

1. **Navigation:** Responsive header, product navigation, modules, industries, resources, authentication links, and CTAs.
2. **Hero:** Compelling value proposition, supporting description, CTAs, and attractive product visualization.
3. **Platform Overview:** Explain the modular, multi-industry architecture and how businesses configure their platform.
4. **Business Modules:** Showcase the general business modules and their benefits.
5. **Industry Solutions:** Explain how Avuny adapts to different industries.
6. **Product Showcase:** Authentic application screenshots, dashboards, and workflows.
7. **Key Benefits:** Highlight genuine product differentiators and business value.
8. **How It Works:** Explain the adoption and onboarding journey.
9. **Integrations:** Display verified integrations only.
10. **Pricing:** Configurable pricing section, without inventing prices or commercial commitments.
11. **FAQ:** Search-friendly questions and answers.
12. **Final CTA & Footer:** Conversion-focused closing section and configurable navigation.

Support future dedicated pages for modules, industries, integrations, features, and resources.

Do not invent product capabilities, customers, testimonials, statistics, integrations, or certifications.

## 5. Payload CMS Architecture

Payload CMS must be the single source of truth for marketing content.

### Collections

Implement appropriate reusable collections, including:

- Pages
- Modules
- Industries
- Features
- Integrations
- Testimonials
- FAQs
- Blog Posts / Articles
- Media

### Globals

Implement:

- Site Settings
- Branding & Design Settings
- Header Configuration
- Footer Configuration
- Navigation
- Homepage Configuration
- Default SEO Settings

Keep the data model simple, reusable, and maintainable. Avoid unnecessary duplication.

### Dynamic Page Builder

Implement a flexible block-based page builder supporting:

- Hero
- Product Showcase
- Feature Sections
- Module Grid
- Industry Grid
- Benefits
- Statistics
- Workflow Steps
- Integrations
- Testimonials
- Pricing
- FAQ
- CTA
- Rich Content

Administrators must be able to add, remove, duplicate, reorder, enable, disable, and edit sections without modifying frontend code.

Each block should support appropriate layout variants and customization options.

## 6. Complete Visual Customization

The entire marketing website must support CMS-managed design settings.

**Colors and themes:**
- Primary, secondary, and accent colors.
- Background, surface, text, muted, and border colors.
- Button colors and styles.
- Light and dark palettes.
- Gradient presets.

**Typography:**
- Heading and body fonts.
- Font weights and sizes.
- Heading scale, line heights, and letter spacing.

**Layout and positioning:**
- Container and maximum content widths.
- Section spacing and padding.
- Grid gaps and column proportions.
- Content alignment and positioning.
- Image positioning and ordering.
- Desktop/mobile layout variants.
- Border radius and shadows.

**Component styling:**
- Buttons.
- Cards.
- Navigation.
- Headers and footers.
- Section backgrounds and appearance.

Support global design tokens and per-section overrides.

Use validated, safe design configuration rather than arbitrary CSS or JavaScript injection.

The objective is to allow substantial website redesign through Payload without developer intervention.

## 7. Internationalization

Support English and Arabic throughout the marketing website.

Requirements:

- Localized CMS content and page slugs.
- Complete LTR/RTL support.
- Proper Arabic typography.
- Localized navigation and CTAs.
- Language switcher.
- Localized metadata and structured data.
- Correct `lang`, `dir`, and `hreflang` attributes.
- Proper localized URLs and canonical handling.

Follow existing repository internationalization conventions and ensure Arabic layouts are deliberately designed rather than merely mirrored.

## 8. SEO Requirements

SEO is a first-class requirement.

### CMS-managed SEO

Every page must support configurable:

- SEO title and meta description.
- Canonical URL.
- Open Graph title, description, and image.
- Twitter/X metadata.
- Index/no-index and follow/no-follow settings.
- Appropriate structured data configuration.

Implement sensible defaults and page-level overrides.

### Technical SEO

Implement:

- Server-rendered or otherwise fully indexable public content.
- Dynamic metadata.
- XML sitemap.
- `robots.txt`.
- Canonical URLs.
- Localized `hreflang` links.
- Open Graph and Twitter Cards.
- Semantic HTML and correct heading hierarchy.
- Breadcrumbs where appropriate.
- Image alt text.
- Clean URLs and appropriate redirects.
- Correct 404 handling.
- No accidental indexing of admin, preview, or draft routes.

### Structured Data

Implement valid JSON-LD where applicable:

- Organization
- WebSite
- SoftwareApplication
- BreadcrumbList
- FAQPage, where appropriate

Structured data must reflect genuine published content. Never fabricate ratings or reviews.

### SEO Scalability

Support independently optimized, indexable pages for individual modules, industries, features, integrations, and articles.

Validate metadata uniqueness, canonical URLs, sitemap coverage, structured data, internal links, and missing metadata.

## 9. Animations & Interactions

Implement polished animations and micro-interactions:

- Scroll-triggered reveals.
- Staggered animations.
- Smooth transitions.
- Hover effects.
- Interactive product previews.
- Subtle background animations.
- Navigation and CTA interactions.

Reuse existing animation dependencies or introduce a lightweight suitable library.

Respect `prefers-reduced-motion`, avoid excessive movement, and prioritize accessibility and performance.

Animation presets should be configurable through Payload where practical.

## 10. Performance, Accessibility & Responsiveness

Ensure the website is production-ready across desktop, tablet, and mobile.

Requirements:

- Excellent Core Web Vitals.
- Optimized images and fonts.
- Efficient caching and revalidation.
- Minimal unnecessary JavaScript.
- Avoid layout shifts.
- Accessible contrast and keyboard navigation.
- Semantic elements and visible focus states.
- Touch-friendly mobile interactions.
- Proper responsive layouts and RTL support.

Target excellent Lighthouse performance, accessibility, and SEO results without compromising usability.

## 11. Engineering Requirements

- Follow existing repository conventions and architecture.
- Use strongly typed Payload configurations and generated types.
- Keep CMS schemas, content fetching, rendering, themes, localization, and SEO properly separated.
- Build reusable frontend components and block renderers.
- Avoid hardcoded marketing content in frontend components.
- Avoid unnecessary dependencies and duplicated infrastructure.
- Protect CMS administration, drafts, and preview functionality.
- Ensure public pages expose published content only.
- Seed the CMS with the complete initial Avuny website content in English and Arabic.
- Provide sensible default design settings and SEO metadata.

## 12. Implementation & Acceptance Criteria

Implementation should cover:

1. Repository and product analysis.
2. Payload integration architecture.
3. CMS collections, globals, blocks, and localization.
4. Design-token and theme customization system.
5. Frontend rendering engine.
6. Complete landing page.
7. English and Arabic content.
8. Technical and CMS-managed SEO.
9. Animations and responsive layouts.
10. Initial CMS seed data.
11. Testing and production build validation.

Run the relevant:

- Type checks.
- Linting.
- Unit and integration tests.
- Production builds.

Test critical functionality, including page rendering, CMS publishing, localization, draft previews, dynamic SEO, sitemap generation, and responsive layouts.

Inspect the final implementation at desktop and mobile sizes.

### Definition of Done

- Premium, polished Avuny marketing website.
- Accurate representation of the actual product.
- Payload CMS controls all marketing content.
- Sections can be added, removed, reordered, and customized.
- Colors, typography, spacing, layouts, and positioning are CMS-configurable.
- English and Arabic work correctly.
- Complete technical SEO foundation.
- Individual industry and module pages are supported.
- Responsive, accessible, and performant design.
- CMS is seeded with initial content.
- Existing Avuny functionality and architecture remain intact.

## 13. Final Implementation Report

Provide:

- Repository analysis and architectural decisions.
- Payload integration approach.
- Collections, globals, and page-builder blocks.
- Available customization capabilities.
- Localization and SEO implementation.
- Database changes and environment variables.
- How to access and manage Payload CMS.
- Commands executed and actual test results.
- Remaining limitations or unfinished tasks.

---

**Guiding principle:** Build a reusable, extensible marketing platform, not a hardcoded landing page. The frontend provides the rendering engine; Payload CMS controls the content, structure, branding, design configuration, and SEO.