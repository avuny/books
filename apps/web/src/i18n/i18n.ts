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
      "attendance",
      "assembly-cost-type",
      "assembly-order",
      "batch",
      "bill-of-materials",
      "common",
      "customer-payment",
      "crm",
      "dashboard",
      "data-exchange",
      "employee",
      "expenses",
      "inventory-adjustment",
      "inventory-costing",
      "inventory-transfer",
      "item",
      "item-category",
      "lead",
      "leave",
      "opportunity",
      "organization",
      "organization-invitation",
      "organization-user",
      "org-structure",
      "party",
      "payment-term",
      "purchase-order",
      "purchase-receipt",
      "purchase-return",
      "purchase-shipment",
      "role",
      "sales-credit-note",
      "sales-delivery",
      "attachment",
      "sales-invoice",
      "sales-order",
      "stock-movement",
      "supplier-credit-note",
      "unit",
      "unit-collection",
      "user",
      "vendor-bill",
      "vendor-payment",
      "warehouse",
      "warehouse-location",
    ],

    returnNull: false,
    // Configure the detector to save to localStorage
    detection: {
      order: ["localStorage", "cookie", "navigator"],
      caches: ["localStorage", "cookie"], // Caches the user's choice
    },
  })

export default i18n
