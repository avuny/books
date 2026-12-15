import { resources } from "@/i18n/resources"
import i18n from "i18next"
import ICU from "i18next-icu"
import { initReactI18next } from "react-i18next"
import LanguageDetector from "i18next-browser-languagedetector"
// <WIP>
// import { resources } from "@avuny/shared"

i18n
  .use(ICU)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,

    fallbackLng: "en",

    defaultNS: "common",

    interpolation: {
      escapeValue: false,
    },
    ns: [
      "accounting",
      "activity",
      "assembly-cost-type",
      "assembly-order",
      "attachment",
      "attendance",
      "batch",
      "bill-of-materials",
      "campaign",
      "common",
      "crm",
      "customer-payment",
      "dashboard",
      "data-exchange",
      "email",
      "employee",
      "expenses",
      "inventory-adjustment",
      "inventory-costing",
      "inventory-transfer",
      "item",
      "item-category",
      "lead",
      "leave",
      "onboarding",
      "opportunity",
      "org-structure",
      "organization",
      "organization-invitation",
      "organization-user",
      "party",
      "payment-term",
      "performance",
      "pos-sale",
      "purchase-order",
      "purchase-receipt",
      "purchase-return",
      "purchase-shipment",
      "recruitment",
      "reports",
      "role",
      "sales-credit-note",
      "sales-delivery",
      "sales-invoice",
      "sales-order",
      "sales-return",
      "self-service",
      "stock-movement",
      "supplier-credit-note",
      "sync",
      "tax",
      "training",
      "unit",
      "unit-collection",
      "unit-conversion",
      "user",
      "vendor-bill",
      "vendor-payment",
      "warehouse",
      "warehouse-location",
      "workspace",
    ],

    returnNull: false,
    // Configure the detector to save to localStorage
    detection: {
      order: ["localStorage", "cookie", "navigator"],
      caches: ["localStorage", "cookie"], // Caches the user's choice
    },
  })

export default i18n
