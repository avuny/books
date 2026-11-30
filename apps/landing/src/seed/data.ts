/**
 * Avuny CMS initial seed data — English & Arabic.
 *
 * Content derived strictly from:
 *   docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md
 *   apps/landing/docs/SPEC.md
 *
 * No fabricated statistics, testimonials, prices, or customer claims.
 */
import type { IndustryItem, Locale, ModuleItem, PageBlock } from "@/types/cms"

// ---------------------------------------------------------------------------
// Site Settings
// ---------------------------------------------------------------------------

export const SEED_SITE_SETTINGS = {
  en: {
    siteName: "Avuny",
    tagline: "One platform. Every industry.",
    contactEmail: "hello@avuny.com",
    appLoginUrl: "/en",
    appSignupUrl: "/en",
    copyrightText: `© ${new Date().getFullYear()} Avuny. All rights reserved.`,
    announcementBar: { enabled: false, text: "", href: "" },
  },
  ar: {
    siteName: "أفوني",
    tagline: "منصة واحدة. كل القطاعات.",
    contactEmail: "hello@avuny.com",
    appLoginUrl: "/ar",
    appSignupUrl: "/ar",
    copyrightText: `© ${new Date().getFullYear()} أفوني. جميع الحقوق محفوظة.`,
    announcementBar: { enabled: false, text: "", href: "" },
  },
}

// ---------------------------------------------------------------------------
// Default SEO
// ---------------------------------------------------------------------------

export const SEED_DEFAULT_SEO = {
  en: {
    titleTemplate: "%s | Avuny",
    defaultTitle: "Avuny — One platform. Every industry.",
    defaultDescription:
      "Avuny is a modular, multi-industry business management platform. Manage inventory, sales, purchasing, accounting, CRM, HR, and industry-specific workflows in one unified system.",
    organizationName: "Avuny",
    organizationDescription:
      "Avuny builds modular business software that adapts to any industry — from retail and manufacturing to gyms, nurseries, and professional services.",
  },
  ar: {
    titleTemplate: "%s | أفوني",
    defaultTitle: "أفوني — منصة واحدة. كل القطاعات.",
    defaultDescription:
      "أفوني منصة إدارة أعمال معيارية متعددة القطاعات. أدر المخزون والمبيعات والمشتريات والمحاسبة وإدارة علاقات العملاء والموارد البشرية وسير العمل الخاصة بكل قطاع في نظام واحد متكامل.",
    organizationName: "أفوني",
    organizationDescription:
      "تبني أفوني برمجيات أعمال معيارية تتكيف مع أي قطاع — من التجزئة والتصنيع إلى الأندية والحضانات والخدمات المهنية.",
  },
}

// ---------------------------------------------------------------------------
// Platform Modules  (derived from MODULAR-MULTI-INDUSTRY-PLATFORM.md § 3.3)
// ---------------------------------------------------------------------------

export const SEED_MODULES: Omit<ModuleItem, "id">[] = [
  // ── Core ─────────────────────────────────────────────────────────────
  {
    key: "core",
    slug: "core-platform",
    tier: "core",
    order: 0,
    icon: "lock",
    name: "Core Platform",
    tagline: "Identity, access, and shared foundations.",
    description:
      "Always-on platform capabilities: organizations, memberships, roles, permissions, shared contacts, audit log, files, and notification infrastructure used by every module.",
    capabilities: [
      { label: "Organizations & multi-tenancy" },
      { label: "Users, roles & permission primitives" },
      { label: "Shared contacts/parties" },
      { label: "Activity log & audit trail" },
      { label: "Files & attachments" },
      { label: "Notifications & communication" },
    ],
    benefits: [
      {
        title: "Single identity layer",
        description:
          "Every customer, supplier, guardian, member, or employee shares one verified contact record — no duplicates across modules.",
      },
      {
        title: "Authoritative permission enforcement",
        description:
          "IAM-style allow/deny statements evaluated server-side. UI hiding is cosmetic; the server enforces access on every request.",
      },
    ],
    dependsOn: [],
  },
  // ── Business ─────────────────────────────────────────────────────────
  {
    key: "inventory",
    slug: "inventory",
    tier: "business",
    order: 10,
    icon: "warehouse",
    name: "Inventory",
    tagline: "Items, warehouses, batches & stock ledger.",
    description:
      "Manage items, unit collections, categories, warehouses, storage locations, batch/lot tracking, stock adjustments, and a centralized movement ledger with running balances in base units.",
    capabilities: [
      { label: "Item & unit collection management" },
      { label: "Physical warehouses & named locations" },
      { label: "Batch & lot traceability" },
      { label: "Stock adjustment with audit trail" },
      { label: "Centralized movement ledger" },
      { label: "WAC-based stock valuation inputs" },
    ],
    benefits: [
      {
        title: "One stock ledger for all modules",
        description:
          "Sales deliveries, purchase receipts, adjustments, and manufacturing outputs all post to the same ledger partitioned per item and location.",
      },
      {
        title: "Base-unit storage, flexible display",
        description:
          "Quantities are always stored in the item's base unit. Display conversions are computed on demand without altering ledger data.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
  {
    key: "sales",
    slug: "sales",
    tier: "business",
    order: 20,
    icon: "shopping-cart",
    name: "Sales",
    tagline: "Quotes, orders, invoices & customer billing.",
    description:
      "Full order-to-cash cycle: sales quotes, orders, delivery notes, invoices, receipts, credit notes, recurring invoices, and POS workflows. Supports service-only organizations without requiring Inventory.",
    capabilities: [
      { label: "Sales quotes & order confirmation" },
      { label: "Delivery notes & shipment tracking" },
      { label: "Customer invoices & receipts" },
      { label: "Credit notes & returns" },
      { label: "POS channel workflows" },
      { label: "Recurring & subscription invoices" },
    ],
    benefits: [
      {
        title: "Service-first design",
        description:
          "Ad-hoc service and non-stock lines work without enabling Inventory. Stock lines integrate through a stable cross-module contract.",
      },
      {
        title: "Complete document lifecycle",
        description: "Every document from quote to payment is linked, traceable, and journal-posted automatically.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
  {
    key: "purchasing",
    slug: "purchasing",
    tier: "business",
    order: 30,
    icon: "truck",
    name: "Purchasing",
    tagline: "Suppliers, purchase orders & receiving.",
    description:
      "Manage supplier relationships, purchase orders, goods receiving, purchase returns, and vendor bills with AP reconciliation.",
    capabilities: [
      { label: "Supplier management" },
      { label: "Purchase orders & approvals" },
      { label: "Goods receipt & partial receiving" },
      { label: "Purchase returns & debit notes" },
      { label: "Vendor bills & AP matching" },
      { label: "Supplier credit notes & reconciliation" },
    ],
    benefits: [
      {
        title: "Fully matched AP cycle",
        description: "Purchase orders, receipts, and vendor bills are linked and reconciled so outstanding payables are always accurate.",
      },
      {
        title: "Flexible receiving",
        description: "Partial receipts, back-orders, and direct returns are all natively supported without workarounds.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
  {
    key: "accounting",
    slug: "accounting",
    tier: "business",
    order: 40,
    icon: "calculator",
    name: "Accounting",
    tagline: "Chart of accounts, journals & financial reports.",
    description:
      "Full double-entry accounting: chart of accounts, journal entries, general ledger, fiscal periods, bank reconciliation, and financial reports including trial balance, P&L, and balance sheet.",
    capabilities: [
      { label: "Chart of accounts" },
      { label: "Automated journal posting" },
      { label: "General ledger & sub-ledgers" },
      { label: "Fiscal period management" },
      { label: "Bank & account reconciliation" },
      { label: "Trial balance, P&L, balance sheet" },
    ],
    benefits: [
      {
        title: "Automated postings from operations",
        description:
          "Sales invoices, purchase bills, inventory adjustments, and payments all generate journal entries automatically — no manual re-entry.",
      },
      {
        title: "Multi-period reporting",
        description: "Compare any two fiscal periods side-by-side with consistent, audit-ready financials.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
  {
    key: "manufacturing",
    slug: "manufacturing",
    tier: "business",
    order: 50,
    icon: "factory",
    name: "Manufacturing",
    tagline: "Bills of materials, work orders & production.",
    description:
      "Define bills of materials, create and execute work orders, track material consumption, record finished goods, and calculate production costs. Integrates with Inventory and optional Purchasing.",
    capabilities: [
      { label: "Bills of materials (BOM)" },
      { label: "Work order management" },
      { label: "Material consumption & scrap" },
      { label: "Finished goods stock posting" },
      { label: "Production costing" },
    ],
    benefits: [
      {
        title: "Reusable BOM engine",
        description:
          "Industry-specific manufacturing presets can be layered without duplicating BOM, work-order, or stock-consumption logic.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }, { moduleKey: "inventory" }],
  },
  {
    key: "crm",
    slug: "crm",
    tier: "business",
    order: 60,
    icon: "users",
    name: "CRM",
    tagline: "Leads, pipelines & customer interactions.",
    description:
      "Track leads, opportunities, pipeline stages, interaction history, and follow-up activities. Optionally integrated with Sales for seamless opportunity-to-order conversion.",
    capabilities: [
      { label: "Lead & opportunity tracking" },
      { label: "Configurable pipeline stages" },
      { label: "Interaction & activity log" },
      { label: "Follow-up scheduling" },
      { label: "Sales integration (opportunity → order)" },
    ],
    benefits: [
      {
        title: "Shared contact foundation",
        description:
          "CRM leads, customers, and suppliers share the same contact record from Core — no duplicate person management.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
  {
    key: "hr",
    slug: "hr",
    tier: "business",
    order: 70,
    icon: "user-check",
    name: "HR",
    tagline: "Employees, attendance & leave management.",
    description:
      "Manage employee records, departments, attendance, leave requests and balances, work schedules, and later payroll integration.",
    capabilities: [
      { label: "Employee records & profiles" },
      { label: "Department hierarchy" },
      { label: "Attendance tracking" },
      { label: "Leave requests & balances" },
      { label: "Work schedule management" },
    ],
    benefits: [
      {
        title: "Foundation for industry verticals",
        description:
          "Gym trainers, nursery staff, clinic doctors, and restaurant employees all use the same HR foundation — no separate staff systems per vertical.",
      },
    ],
    dependsOn: [{ moduleKey: "core" }],
  },
]

// ---------------------------------------------------------------------------
// Industry Catalog  (derived from MODULAR-MULTI-INDUSTRY-PLATFORM.md § 4)
// ---------------------------------------------------------------------------

export const SEED_INDUSTRIES: Omit<IndustryItem, "id" | "recommendedModules">[] = [
  {
    key: "retail-wholesale",
    slug: "retail-wholesale",
    readiness: "available",
    order: 0,
    icon: "store",
    name: "Retail & Wholesale",
    tagline: "Store operations, POS, and multi-branch distribution.",
    description:
      "Configure Avuny for general retail, supermarkets, fashion, electronics, pharmacies, wholesale distributors, and multi-branch stores. Enable Inventory, Sales/POS, Purchasing, and Accounting to cover the full retail operation.",
    niches: [
      { label: "General retail" },
      { label: "Supermarkets & grocery" },
      { label: "Fashion & apparel" },
      { label: "Electronics" },
      { label: "Pharmacies" },
      { label: "Wholesale distributors" },
      { label: "Multi-branch stores" },
    ],
    workflows: [
      {
        title: "Store operations & POS",
        description: "Process sales at the counter, manage cashier shifts, and handle customer returns.",
      },
      {
        title: "Inventory & stock control",
        description: "Track item quantities per location with batch/lot support and barcode-ready workflows.",
      },
      {
        title: "Purchasing & supplier management",
        description: "Create purchase orders, receive goods, and reconcile vendor bills.",
      },
    ],
  },
  {
    key: "food-hospitality",
    slug: "food-hospitality",
    readiness: "planned",
    order: 1,
    icon: "building-2",
    name: "Food & Hospitality",
    tagline: "Menus, kitchen workflows, and guest operations.",
    description:
      "Restaurants, cafés, cloud kitchens, bakeries, catering, and hotels. Industry-specific menus, table management, kitchen tickets, recipes, and reservations on top of shared Sales, Inventory, and HR.",
    niches: [
      { label: "Restaurants & cafés" },
      { label: "Quick-service & fast food" },
      { label: "Cloud kitchens" },
      { label: "Bakeries & catering" },
      { label: "Hotels & guest houses" },
    ],
    workflows: [
      {
        title: "Menu & order management",
        description: "Define menus with modifiers, take table or delivery orders, and dispatch kitchen tickets.",
      },
      {
        title: "Recipe & production",
        description: "Link menu items to recipes and auto-consume ingredients from inventory.",
      },
    ],
  },
  {
    key: "healthcare-clinics",
    slug: "healthcare-clinics",
    readiness: "planned",
    order: 2,
    icon: "clipboard-check",
    name: "Healthcare & Clinics",
    tagline: "Patients, appointments, and clinical documentation.",
    description:
      "Medical, dental, physiotherapy, diagnostic, and veterinary clinics. Patient records, appointments, encounters, treatment plans, and service billing on the shared platform.",
    niches: [
      { label: "Medical & general practice" },
      { label: "Dental clinics" },
      { label: "Physiotherapy" },
      { label: "Diagnostic & imaging centers" },
      { label: "Veterinary clinics" },
    ],
    workflows: [
      {
        title: "Patient scheduling",
        description: "Book, reschedule, and confirm appointments with configurable service durations.",
      },
      {
        title: "Clinical encounter & billing",
        description: "Record encounter notes and auto-generate service invoices through the Sales module.",
      },
    ],
  },
  {
    key: "nursery-childcare",
    slug: "nursery-childcare",
    readiness: "planned",
    order: 3,
    icon: "users",
    name: "Nursery & Childcare",
    tagline: "Children, guardians, groups & safe pickup.",
    description:
      "Nurseries, daycare centers, preschool, and after-school childcare. Enrolment, attendance, authorized pickup, daily reports, group management, and tuition invoicing.",
    niches: [
      { label: "Nurseries & daycare" },
      { label: "Preschool & kindergarten" },
      { label: "After-school childcare" },
    ],
    workflows: [
      {
        title: "Enrolment & group assignment",
        description: "Register children, link guardians, and assign classrooms or age groups.",
      },
      {
        title: "Attendance & pickup authorization",
        description: "Track daily arrivals and departures with verified guardian pickup lists.",
      },
    ],
  },
  {
    key: "fitness-sports",
    slug: "fitness-sports",
    readiness: "planned",
    order: 4,
    icon: "activity",
    name: "Fitness & Sports",
    tagline: "Members, plans, classes & check-ins.",
    description:
      "Gyms, personal training studios, yoga/Pilates, sports clubs, and martial arts academies. Memberships, renewals, freezes, class bookings, attendance, and trainer management.",
    niches: [
      { label: "Gyms & fitness centers" },
      { label: "Personal training studios" },
      { label: "Yoga & Pilates" },
      { label: "Sports clubs" },
      { label: "Martial arts academies" },
    ],
    workflows: [
      {
        title: "Membership & billing",
        description: "Create membership plans, process renewals and freezes, and auto-invoice through Sales.",
      },
      {
        title: "Class scheduling & attendance",
        description: "Publish class schedules, manage bookings, and track member attendance and check-ins.",
      },
    ],
  },
  {
    key: "manufacturing-production",
    slug: "manufacturing-production",
    readiness: "available",
    order: 5,
    icon: "factory",
    name: "Manufacturing & Production",
    tagline: "BOMs, work orders & production routing.",
    description:
      "Food production, textiles, furniture, packaging, printing, and assembly. Industry-specific production routing, quality checks, and scrap tracking on top of the shared Manufacturing module.",
    niches: [
      { label: "Food & beverage production" },
      { label: "Textiles & garments" },
      { label: "Furniture & woodworking" },
      { label: "Packaging & printing" },
      { label: "Metal workshops & assembly" },
    ],
    workflows: [
      {
        title: "Bill of materials & production",
        description: "Define multi-level BOMs, issue work orders, and record material consumption and finished output.",
      },
      {
        title: "Inventory & cost integration",
        description: "Automatically post produced quantities to the stock ledger and calculate production cost.",
      },
    ],
  },
  {
    key: "professional-services",
    slug: "professional-services",
    readiness: "available",
    order: 6,
    icon: "workflow",
    name: "Professional & Field Services",
    tagline: "Engagements, timesheets & service delivery.",
    description:
      "IT agencies, consultants, legal offices, cleaning, maintenance, security, and creative studios. CRM, project-based billing through Sales, HR, and service contracts without custom vertical code.",
    niches: [
      { label: "IT & software agencies" },
      { label: "Marketing & creative studios" },
      { label: "Consulting & advisory" },
      { label: "Legal & accounting offices" },
      { label: "Field service (cleaning, maintenance, security)" },
    ],
    workflows: [
      {
        title: "Client engagement & billing",
        description: "Track client engagements with CRM, raise service invoices through Sales, and log time.",
      },
      {
        title: "Staff & scheduling",
        description: "Assign field workers via HR, manage schedules, and log attendance.",
      },
    ],
  },
]

// ---------------------------------------------------------------------------
// FAQs
// ---------------------------------------------------------------------------

export const SEED_FAQS = [
  {
    en: {
      question: "What kind of businesses can use Avuny?",
      answer:
        "Avuny is designed for any organization that needs to manage business operations — from a small service agency to a multi-branch retail chain, a gym, a nursery, or a manufacturing workshop. The modular design means you enable only the capabilities your business actually needs.",
      category: "Platform",
      order: 0,
    },
    ar: {
      question: "ما أنواع الشركات التي تستطيع استخدام أفوني؟",
      answer:
        "صممت أفوني لأي منظمة تحتاج إلى إدارة عملياتها — من وكالة خدمات صغيرة إلى سلسلة متاجر متعددة الفروع، أو ناد رياضي، أو حضانة، أو ورشة تصنيع. البنية المعيارية تعني أنك تُفعّل فقط الإمكانيات التي تحتاجها فعلاً.",
      category: "المنصة",
      order: 0,
    },
  },
  {
    en: {
      question: "Can I use multiple industry modules at the same time?",
      answer:
        "Yes. A business that runs a retail shop and a gym can enable both vertical configurations in the same organization. All modules share the same contacts, inventory, sales, and accounting foundation.",
      category: "Platform",
      order: 1,
    },
    ar: {
      question: "هل يمكنني استخدام وحدات قطاعات متعددة في نفس الوقت؟",
      answer:
        "نعم. يمكن للشركة التي تدير متجراً تجزئة وناداً رياضياً في آنٍ واحد تفعيل إعدادات القطاعين في نفس المنظمة. تشترك جميع الوحدات في نفس جهات الاتصال والمخزون والمبيعات وأساس المحاسبة.",
      category: "المنصة",
      order: 1,
    },
  },
  {
    en: {
      question: "Is the inventory module required for every organization?",
      answer:
        "No. The Sales module is designed to work without Inventory. Service-only businesses can raise quotes, orders, invoices, and receipts for ad-hoc service lines without enabling stock management at all.",
      category: "Modules",
      order: 2,
    },
    ar: {
      question: "هل وحدة المخزون مطلوبة لكل منظمة؟",
      answer:
        "لا. صُممت وحدة المبيعات للعمل بدون المخزون. يمكن لشركات الخدمات إنشاء عروض أسعار وطلبات وفواتير وإيصالات لبنود خدمات مخصصة دون تفعيل إدارة المخزون على الإطلاق.",
      category: "الوحدات",
      order: 2,
    },
  },
  {
    en: {
      question: "Does Avuny support Arabic and right-to-left layouts?",
      answer:
        "Yes. Arabic is a first-class language in Avuny. The entire interface — navigation, forms, tables, and reports — renders correctly in RTL layout with appropriate Arabic typography.",
      category: "Localization",
      order: 3,
    },
    ar: {
      question: "هل يدعم أفوني اللغة العربية وتخطيطات الكتابة من اليمين لليسار؟",
      answer:
        "نعم. العربية لغة أساسية في أفوني. تعمل الواجهة بأكملها — التنقل والنماذج والجداول والتقارير — بشكل صحيح في تخطيط RTL مع الطباعة العربية المناسبة.",
      category: "التعريب",
      order: 3,
    },
  },
  {
    en: {
      question: "Is data from disabled modules preserved?",
      answer:
        "Yes. Disabling a module never deletes business data. The data is preserved and accessible again if the module is re-enabled. This is a core non-negotiable principle of the platform.",
      category: "Platform",
      order: 4,
    },
    ar: {
      question: "هل تُحفظ بيانات الوحدات التي يتم تعطيلها؟",
      answer:
        "نعم. تعطيل وحدة لا يحذف بيانات الأعمال مطلقاً. تُحفظ البيانات وتعود متاحة عند إعادة تفعيل الوحدة. هذا مبدأ أساسي غير قابل للتفاوض في المنصة.",
      category: "المنصة",
      order: 4,
    },
  },
  {
    en: {
      question: "How does Avuny handle permissions and access control?",
      answer:
        "Avuny uses an IAM-style role-based access control system. Each organization defines roles with explicit allow/deny statements per resource and action. All permissions are enforced server-side — hiding a UI element is cosmetic, not authorization.",
      category: "Security",
      order: 5,
    },
    ar: {
      question: "كيف يتعامل أفوني مع الصلاحيات والتحكم في الوصول؟",
      answer:
        "يستخدم أفوني نظام تحكم في الوصول مبني على الأدوار بأسلوب IAM. تُعرّف كل منظمة أدواراً بعبارات سماح/رفض صريحة لكل مورد وعملية. تُطبَّق جميع الصلاحيات على جانب الخادم — إخفاء عنصر واجهة مستخدم هو تجميل فقط، وليس تفويضاً.",
      category: "الأمان",
      order: 5,
    },
  },
]

// ---------------------------------------------------------------------------
// Header Configuration
// ---------------------------------------------------------------------------

export const SEED_HEADER = {
  en: {
    sticky: true,
    showLanguageSwitcher: true,
    showThemeToggle: true,
    navItems: [
      {
        label: "Platform",
        href: "/",
        children: [
          { label: "How it works", description: "Understand the modular architecture", href: "/#how-it-works" },
          { label: "Pricing", description: "Transparent, configurable plans", href: "/#pricing" },
        ],
      },
      { label: "Modules", href: "/en/modules" },
      { label: "Industries", href: "/en/industries" },
      { label: "Integrations", href: "/en/integrations" },
      { label: "Resources", href: "/en/resources" },
    ],
    loginCta: { label: "Sign in", href: "/en", variant: "ghost" },
    primaryCta: { label: "Start free", href: "/en", variant: "primary" },
  },
  ar: {
    sticky: true,
    showLanguageSwitcher: true,
    showThemeToggle: true,
    navItems: [
      {
        label: "المنصة",
        href: "/",
        children: [
          { label: "كيف يعمل", description: "تعرف على البنية المعيارية", href: "/#how-it-works" },
          { label: "الأسعار", description: "خطط شفافة وقابلة للتهيئة", href: "/#pricing" },
        ],
      },
      { label: "الوحدات", href: "/ar/modules" },
      { label: "القطاعات", href: "/ar/industries" },
      { label: "التكاملات", href: "/ar/integrations" },
      { label: "الموارد", href: "/ar/resources" },
    ],
    loginCta: { label: "تسجيل الدخول", href: "/ar", variant: "ghost" },
    primaryCta: { label: "ابدأ مجاناً", href: "/ar", variant: "primary" },
  },
}

// ---------------------------------------------------------------------------
// Footer Configuration
// ---------------------------------------------------------------------------

export const SEED_FOOTER = {
  en: {
    summary:
      "Avuny is a modular, multi-industry business management platform. Configure only what you need. Scale without switching systems.",
    columns: [
      {
        title: "Platform",
        links: [
          { label: "Modules", href: "/en/modules" },
          { label: "Industries", href: "/en/industries" },
          { label: "Integrations", href: "/en/integrations" },
          { label: "Pricing", href: "/en/#pricing" },
        ],
      },
      {
        title: "Resources",
        links: [
          { label: "Documentation", href: "/en/resources" },
          { label: "Blog", href: "/en/resources" },
          { label: "Release notes", href: "/en/resources" },
        ],
      },
      {
        title: "Company",
        links: [
          { label: "About", href: "/en/#about" },
          { label: "Contact", href: "/en/#contact" },
        ],
      },
    ],
    legalLinks: [
      { label: "Privacy Policy", href: "/en/privacy" },
      { label: "Terms of Service", href: "/en/terms" },
    ],
  },
  ar: {
    summary:
      "أفوني منصة إدارة أعمال معيارية متعددة القطاعات. هيّء ما تحتاجه فقط. توسّع دون تغيير الأنظمة.",
    columns: [
      {
        title: "المنصة",
        links: [
          { label: "الوحدات", href: "/ar/modules" },
          { label: "القطاعات", href: "/ar/industries" },
          { label: "التكاملات", href: "/ar/integrations" },
          { label: "الأسعار", href: "/ar/#pricing" },
        ],
      },
      {
        title: "الموارد",
        links: [
          { label: "التوثيق", href: "/ar/resources" },
          { label: "المدونة", href: "/ar/resources" },
          { label: "ملاحظات الإصدار", href: "/ar/resources" },
        ],
      },
      {
        title: "الشركة",
        links: [
          { label: "من نحن", href: "/ar/#about" },
          { label: "تواصل معنا", href: "/ar/#contact" },
        ],
      },
    ],
    legalLinks: [
      { label: "سياسة الخصوصية", href: "/ar/privacy" },
      { label: "شروط الخدمة", href: "/ar/terms" },
    ],
  },
}


// ---------------------------------------------------------------------------
// Arabic translations for Modules & Industries (1:1 key parity)
// ---------------------------------------------------------------------------

export const SEED_MODULES_AR: Record<
  string,
  Pick<ModuleItem, "name" | "tagline" | "description" | "capabilities" | "benefits">
> = {
  core: {
    name: "المنصة الأساسية",
    tagline: "الهوية والصلاحيات والأسس المشتركة.",
    description:
      "قدرات المنصة الدائمة: المنظمات، العضويات، الأدوار، الصلاحيات، جهات الاتصال المشتركة، سجل النشاطات، الملفات، وبنية الإشعارات المستخدمة في كل وحدة.",
    capabilities: [
      { label: "المنظمات وتعدد المستأجرين" },
      { label: "المستخدمون والأدوار والصلاحيات" },
      { label: "جهات الاتصال والأطراف المشتركة" },
      { label: "سجل النشاطات والتدقيق" },
      { label: "إدارة الملفات والمرفقات" },
      { label: "الإشعارات والتواصل" },
    ],
    benefits: [
      {
        title: "طبقة هوية موحدة",
        description:
          "كل عميل أو مورد أو ولي أمر أو عضو أو موظف يتشارك سجل جهة اتصال موحداً دون تكرار عبر الوحدات.",
      },
      {
        title: "تطبيق صارم للصلاحيات",
        description:
          "صلاحيات بأسلوب IAM تُقيّم على جانب الخادم في كل طلب، وليس مجرد إخفاء في الواجهة.",
      },
    ],
  },
  inventory: {
    name: "المخزون والمستودعات",
    tagline: "دفتر حركات مخزون غير قابل للتعديل ومتعدد المستودعات.",
    description:
      "أدر الأصناف والوحدات والمستودعات والمواقع والتسويات المخزنية من خلال دفتر حركات مخزنية مركزي بالوحدة الأساسية مع تتبع الأرصدة التراكمية.",
    capabilities: [
      { label: "كتالوج الأصناف والوحدات والتصنيفات" },
      { label: "المستودعات والمواقع الفعلية" },
      { label: "تسويات المخزون (مسودة، اعتماد، إلغاء)" },
      { label: "دفتر حركات المخزون بالوحدة الأساسية" },
      { label: "الأرصدة التراكمية لكل صنف وموقع" },
    ],
    benefits: [
      {
        title: "مصدر حقيقة واحد للمخزون",
        description:
          "كل عملية تؤثر في الكميات تُسجّل في دفتر الحركات المخزنية بالوحدة الأساسية مع رصيد تراكمي تاريخي دقيق.",
      },
    ],
  },
  sales: {
    name: "المبيعات ونقاط البيع",
    tagline: "عروض الأسعار والطلبات والفواتير والبيع السريع.",
    description:
      "أدر دورة المبيعات الكاملة من عروض الأسعار وطلبات البيع إلى الفوترة والتحصيل المرتبطة مباشرة بالمخزون والمحاسبة.",
    capabilities: [
      { label: "عروض الأسعار وطلبات البيع" },
      { label: "الفواتير والمرتجعات" },
      { label: "قوائم الأسعار والخصومات" },
      { label: "تكامل تلقائي مع حركات المخزون" },
    ],
  },
  purchasing: {
    name: "المشتريات والموردون",
    tagline: "طلبات الشراء والاستلام وفواتير الموردين.",
    description:
      "نظّم دورة الشراء من طلبات الشراء واستلام البضائع في المستودعات إلى فواتير الموردين والذمم الدائنة.",
    capabilities: [
      { label: "طلبات الشراء واعتمادها" },
      { label: "سندات الاستلام المخزني" },
      { label: "فواتير الموردين والذمم" },
      { label: "ربط مباشر مع سجل الموردين" },
    ],
  },
  accounting: {
    name: "المحاسبة والمالية",
    tagline: "دليل الحسابات والقيود اليومية والتقارير المالية.",
    description:
      "نظام محاسبي متكامل يربط العمليات التشغيلية بالقيود المالية والتقارير الدورية بشكل آلي.",
    capabilities: [
      { label: "دليل الحسابات المرن" },
      { label: "القيود اليومية الآلية واليدوية" },
      { label: "الذمم المدينة والدائنة" },
      { label: "التقارير والقوائم المالية" },
    ],
  },
  manufacturing: {
    name: "التصنيع والإنتاج",
    tagline: "قوائم المواد وأوامر التشغيل والتكاليف.",
    description:
      "خطط ونفّذ عمليات الإنتاج باستخدام قوائم المواد (BOM) وأوامر العمل واستهلاك المواد الخام.",
    capabilities: [
      { label: "قوائم المواد والمكونات (BOM)" },
      { label: "أوامر التشغيل والإنتاج" },
      { label: "سحب المواد الخام وإدخال المنتج التام" },
    ],
  },
  crm: {
    name: "إدارة علاقات العملاء",
    tagline: "الفرص البيعية ومتابعة العملاء.",
    description:
      "تتبع العملاء المحتملين ومراحل المبيعات وسجل التواصل في مكان واحد مرتبط بجهات الاتصال.",
    capabilities: [
      { label: "إدارة العملاء المحتملين والفرص" },
      { label: "مراحل البيع والمتابعة" },
      { label: "سجل التواصل الموحد" },
    ],
  },
  hr: {
    name: "الموارد البشرية والرواتب",
    tagline: "ملفات الموظفين والحضور ومسيرات الرواتب.",
    description:
      "أدر بيانات الموظفين والهيكل التنظيمي والحضور والإجازات ومسيرات الرواتب.",
    capabilities: [
      { label: "ملفات الموظفين والعقود" },
      { label: "الحضور والإجازات" },
      { label: "مسيرات الرواتب والاستحقاقات" },
    ],
  },
}

export const SEED_INDUSTRIES_AR: Record<
  string,
  Pick<IndustryItem, "name" | "tagline" | "description" | "niches" | "workflows">
> = {
  "retail-wholesale": {
    name: "التجزئة والجملة",
    tagline: "عمليات بيع متعددة الفروع والمستودعات.",
    description:
      "إدارة موحدة للمخزون والمبيعات والمشتريات ونقاط البيع عبر الفروع والمستودعات.",
    niches: [{ label: "متاجر التجزئة" }, { label: "شركات التوزيع والجملة" }],
    workflows: [
      { title: "إدارة المخزون والفروع", description: "تتبع الكميات والأسعار في كل مستودع." },
    ],
  },
  "food-hospitality": {
    name: "الأغذية والضيافة",
    tagline: "إدارة المكونات والطلبات والمطابخ.",
    description:
      "ضبط مخزون المكونات والوصفات وطلبات التشغيل اليومية للمطاعم والمقاهي.",
    niches: [{ label: "المطاعم والمقاهي" }, { label: "المطابخ السحابية" }],
  },
  "healthcare-clinics": {
    name: "الرعاية الصحية والعيادات",
    tagline: "إدارة المواعيد والملفات والفوترة الطبية.",
    description:
      "تنظيم جداول العيادات وسجلات المرضى والمستلزمات الطبية والفواتير.",
    niches: [{ label: "العيادات التخصصية" }, { label: "المراكز الطبية" }],
  },
  "nursery-childcare": {
    name: "الحضانات ورعاية الأطفال",
    tagline: "سجلات الأطفال وأولياء الأمور والحضور.",
    description:
      "إدارة شاملة للحضانات تشمل تسجيل الأطفال وأولياء الأمور والحضور اليومي والفوترة.",
    niches: [{ label: "الحضانات ورياض الأطفال" }],
  },
  "fitness-sports": {
    name: "الأندية واللياقة البدنية",
    tagline: "الاشتراكات والعضويات والجداول الرياضية.",
    description:
      "إدارة عضويات الأندية الرياضية والاشتراكات المتجددة وحجوزات الحصص.",
    niches: [{ label: "الأندية الرياضية" }, { label: "استوديوهات اللياقة" }],
  },
  "manufacturing-production": {
    name: "التصنيع والإنتاج",
    tagline: "خطوط الإنتاج والمواد الخام والمنتجات التامة.",
    description:
      "ربط أوامر التصنيع وقوائم المواد مباشرة مع المخزون والمشتريات والمحاسبة.",
    niches: [{ label: "المصانع والورش" }],
  },
  "professional-services": {
    name: "الخدمات المهنية",
    tagline: "المشاريع والعقود وفوترة العملاء.",
    description:
      "إدارة العقود والمشاريع والعملاء والفواتير لشركات الاستشارات والخدمات.",
    niches: [{ label: "شركات الاستشارات" }, { label: "الوكالات والخدمات" }],
  },
}

// ---------------------------------------------------------------------------
// Homepage Blocks (en & ar) — aligned strictly with MODULAR-MULTI-INDUSTRY-PLATFORM.md
// ---------------------------------------------------------------------------

export const SEED_HOMEPAGE_BLOCKS: Record<Locale, PageBlock[]> = {
  en: [
    {
      blockType: "hero",
      enabled: true,
      variant: "split",
      eyebrow: "Modular Multi-Industry Platform",
      headline: "One platform. Every industry.",
      subheadline:
        "Configure only the modules your business needs today — inventory, sales, purchasing, accounting, CRM, HR, or industry workflows — all on one unified core.",
      primaryCta: { label: "Explore Modules", href: "/en/modules", variant: "primary" },
      secondaryCta: { label: "See Industries", href: "/en/industries", variant: "outline" },
      showProductPreview: true,
    },
    {
      blockType: "productShowcase",
      enabled: true,
      anchorId: "platform",
      eyebrow: "Unified Architecture",
      heading: "Shared core, composable business modules",
      subheading:
        "Every module shares the same organizations, contacts, permissions, audit log, and stock movement ledger — zero duplicate data or brittle syncs.",
      tabs: [
        {
          key: "core",
          label: "Core Identity",
          title: "Organizations, Roles & Permissions",
          description:
            "Server-enforced IAM-style RBAC, shared party records, and full activity audit trails across every workspace.",
          highlights: [
            { text: "Multi-tenant organization isolation" },
            { text: "Shared contacts across all modules" },
            { text: "Granular allow/deny role policies" },
          ],
        },
        {
          key: "inventory",
          label: "Inventory Ledger",
          title: "Append-only Stock Movements",
          description:
            "Every quantity change flows through a single base-unit ledger with chronological running balances per item and location.",
          highlights: [
            { text: "Base-unit precision with display conversion" },
            { text: "Draft, confirm, and cancel workflows" },
            { text: "Multi-warehouse & location tracking" },
          ],
        },
      ],
    },
    {
      blockType: "moduleGrid",
      enabled: true,
      anchorId: "modules",
      variant: "grouped",
      eyebrow: "Platform Modules",
      heading: "Enable what you need. Grow without switching.",
      subheading:
        "Start with Core + Inventory and activate Sales, Purchasing, Accounting, Manufacturing, CRM, or HR whenever your operations expand.",
      tierFilter: "all",
      cta: { label: "View all modules", href: "/en/modules", variant: "outline" },
    },
    {
      blockType: "industryGrid",
      enabled: true,
      anchorId: "industries",
      variant: "cards",
      eyebrow: "Industry Solutions",
      heading: "Adapted to how your industry actually works",
      subheading:
        "Combine general business modules with industry-specific entities, workflows, and terminology.",
      cta: { label: "Explore all industries", href: "/en/industries", variant: "outline" },
    },
    {
      blockType: "workflowSteps",
      enabled: true,
      anchorId: "how-it-works",
      variant: "timeline",
      eyebrow: "How It Works",
      heading: "From setup to daily operations in three steps",
      steps: [
        {
          stepNumber: "01",
          icon: "building-2",
          title: "Create your organization",
          description:
            "Set up your workspace, invite your team, and define role-based permissions.",
        },
        {
          stepNumber: "02",
          icon: "layers",
          title: "Activate your modules",
          description:
            "Enable the business and industry modules that match your current operations.",
        },
        {
          stepNumber: "03",
          icon: "workflow",
          title: "Operate on one unified ledger",
          description:
            "Run inventory, sales, purchasing, and accounting on a single source of truth.",
        },
      ],
    },
    {
      blockType: "pricing",
      enabled: true,
      anchorId: "pricing",
      eyebrow: "Configurable Plans",
      heading: "Pay only for the modules you activate",
      subheading:
        "Plans are configured per organization based on active modules and usage limits — no forced bundles.",
      showBillingToggle: false,
      tiers: [
        {
          name: "Modular Starter",
          tagline: "For focused teams starting with core operations",
          priceLabel: "Configured per module",
          highlighted: false,
          features: [
            { text: "Core Platform (organizations, roles, audit log)" },
            { text: "Select individual business modules" },
            { text: "Bilingual EN & AR interface (RTL)" },
          ],
          cta: { label: "Get started", href: "/en/modules", variant: "outline" },
        },
        {
          name: "Multi-Module Business",
          badge: "Flexible",
          tagline: "For growing businesses connecting operations end-to-end",
          priceLabel: "Custom module bundle",
          highlighted: true,
          features: [
            { text: "Core + Inventory, Sales, Purchasing & Accounting" },
            { text: "Optional Industry Module add-ons" },
            { text: "Server-enforced IAM permissions" },
          ],
          cta: { label: "Explore modules", href: "/en/modules", variant: "primary" },
        },
      ],
      footnote: "Contact us for organization-specific module configuration.",
    },
    {
      blockType: "faq",
      enabled: true,
      anchorId: "faq",
      variant: "accordion",
      eyebrow: "FAQ",
      heading: "Frequently asked questions",
    },
    {
      blockType: "cta",
      enabled: true,
      variant: "banner",
      eyebrow: "Ready to simplify your stack?",
      headline: "Build your business platform module by module.",
      description:
        "Explore the core architecture, business modules, and industry solutions in detail.",
      primaryCta: { label: "Browse Modules", href: "/en/modules", variant: "primary" },
      secondaryCta: { label: "Browse Industries", href: "/en/industries", variant: "outline" },
    },
  ],
  ar: [
    {
      blockType: "hero",
      enabled: true,
      variant: "split",
      eyebrow: "منصة معيارية متعددة القطاعات",
      headline: "منصة واحدة. كل القطاعات.",
      subheadline:
        "فعّل الوحدات التي يحتاجها عملك اليوم فقط — المخزون، المبيعات، المشتريات، المحاسبة، علاقات العملاء، الموارد البشرية، أو سير العمل القطاعي — على نواة واحدة موحدة.",
      primaryCta: { label: "استكشف الوحدات", href: "/ar/modules", variant: "primary" },
      secondaryCta: { label: "تصفح القطاعات", href: "/ar/industries", variant: "outline" },
      showProductPreview: true,
    },
    {
      blockType: "productShowcase",
      enabled: true,
      anchorId: "platform",
      eyebrow: "بنية موحدة",
      heading: "نواة مشتركة، وحدات أعمال قابلة للتركيب",
      subheading:
        "تتشارك كل وحدة نفس المنظمات وجهات الاتصال والصلاحيات وسجل التدقيق ودفتر حركات المخزون — دون تكرار للبيانات.",
      tabs: [
        {
          key: "core",
          label: "الهوية الأساسية",
          title: "المنظمات والأدوار والصلاحيات",
          description:
            "صلاحيات IAM مطبّقة على الخادم، وسجلات أطراف موحدة، وسجل تدقيق كامل لكل عملية.",
          highlights: [
            { text: "عزل كامل لبيانات كل منظمة" },
            { text: "جهات اتصال مشتركة عبر جميع الوحدات" },
            { text: "سياسات سماح ومنع دقيقة للأدوار" },
          ],
        },
        {
          key: "inventory",
          label: "دفتر المخزون",
          title: "حركات مخزون غير قابلة للتعديل",
          description:
            "كل تغير في الكميات يمر عبر دفتر موحد بالوحدة الأساسية مع رصيد تراكمي زمني لكل صنف وموقع.",
          highlights: [
            { text: "تخزين بالوحدة الأساسية وتحويل مرن للعرض" },
            { text: "سير عمل مسودة واعتماد وإلغاء" },
            { text: "تتبع متعدد المستودعات والمواقع" },
          ],
        },
      ],
    },
    {
      blockType: "moduleGrid",
      enabled: true,
      anchorId: "modules",
      variant: "grouped",
      eyebrow: "وحدات المنصة",
      heading: "فعّل ما تحتاجه. توسّع دون تغيير النظام.",
      subheading:
        "ابدأ بالمنصة الأساسية والمخزون وفعّل المبيعات والمشتريات والمحاسبة والتصنيع وعلاقات العملاء متى توسعت أعمالك.",
      tierFilter: "all",
      cta: { label: "عرض جميع الوحدات", href: "/ar/modules", variant: "outline" },
    },
    {
      blockType: "industryGrid",
      enabled: true,
      anchorId: "industries",
      variant: "cards",
      eyebrow: "حلول القطاعات",
      heading: "مصممة لتلائم طبيعة قطاعك",
      subheading:
        "ادمج وحدات الأعمال العامة مع الكيانات وسير العمل والمصطلحات الخاصة بقطاعك.",
      cta: { label: "استكشف جميع القطاعات", href: "/ar/industries", variant: "outline" },
    },
    {
      blockType: "workflowSteps",
      enabled: true,
      anchorId: "how-it-works",
      variant: "timeline",
      eyebrow: "كيف يعمل",
      heading: "من التأسيس إلى التشغيل اليومي في ثلاث خطوات",
      steps: [
        {
          stepNumber: "01",
          icon: "building-2",
          title: "أنشئ منظمتك",
          description: "أسس مساحة عملك، وادعُ فريقك، وحدد الأدوار والصلاحيات.",
        },
        {
          stepNumber: "02",
          icon: "layers",
          title: "فعّل وحداتك",
          description: "اختر وحدات الأعمال والقطاع المناسبة لعملياتك الحالية.",
        },
        {
          stepNumber: "03",
          icon: "workflow",
          title: "اعمل على مصدر حقيقة واحد",
          description: "أدر المخزون والمبيعات والمشتريات والمحاسبة في نظام متكامل.",
        },
      ],
    },
    {
      blockType: "pricing",
      enabled: true,
      anchorId: "pricing",
      eyebrow: "خطط قابلة للتهيئة",
      heading: "ادفع فقط مقابل الوحدات التي تفعّلها",
      subheading:
        "تُهيّأ الخطط لكل منظمة بناءً على الوحدات المفعّلة وحدود الاستخدام — دون حزم مفروضة.",
      showBillingToggle: false,
      tiers: [
        {
          name: "البداية المعيارية",
          tagline: "للفرق المركّزة التي تبدأ بالعمليات الأساسية",
          priceLabel: "تُهيّأ حسب الوحدة",
          highlighted: false,
          features: [
            { text: "المنصة الأساسية (المنظمات، الأدوار، سجل التدقيق)" },
            { text: "اختيار وحدات الأعمال الفردية" },
            { text: "واجهة ثنائية اللغة (عربي RTL / إنجليزي)" },
          ],
          cta: { label: "ابدأ الآن", href: "/ar/modules", variant: "outline" },
        },
        {
          name: "الأعمال المتكاملة",
          badge: "مرنة",
          tagline: "للشركات النامية التي تربط عملياتها من البداية للنهاية",
          priceLabel: "حزمة وحدات مخصصة",
          highlighted: true,
          features: [
            { text: "الأساسية + المخزون والمبيعات والمشتريات والمحاسبة" },
            { text: "إضافات اختيارية لوحدات القطاعات" },
            { text: "صلاحيات IAM مطبّقة على الخادم" },
          ],
          cta: { label: "استكشف الوحدات", href: "/ar/modules", variant: "primary" },
        },
      ],
      footnote: "تواصل معنا لتهيئة الوحدات المناسبة لمنظمتك.",
    },
    {
      blockType: "faq",
      enabled: true,
      anchorId: "faq",
      variant: "accordion",
      eyebrow: "الأسئلة الشائعة",
      heading: "أسئلة متكررة",
    },
    {
      blockType: "cta",
      enabled: true,
      variant: "banner",
      eyebrow: "مستعد لتبسيط أنظمتك؟",
      headline: "ابنِ منصة أعمالك وحدةً تلو الأخرى.",
      description: "استكشف البنية الأساسية ووحدات الأعمال وحلول القطاعات بالتفصيل.",
      primaryCta: { label: "تصفح الوحدات", href: "/ar/modules", variant: "primary" },
      secondaryCta: { label: "تصفح القطاعات", href: "/ar/industries", variant: "outline" },
    },
  ],
}
