import { useTranslation } from "react-i18next"

/**
 * Static label maps for tax enums. Typed i18n keys cannot be built from
 * template strings, so every key is written out once here.
 */
export function useTaxLabels() {
  const { t } = useTranslation("tax")

  const kinds: Record<string, string> = {
    VAT: t("codes.kinds.VAT"),
    WITHHOLDING: t("codes.kinds.WITHHOLDING"),
    INCOME: t("codes.kinds.INCOME"),
    TABLE: t("codes.kinds.TABLE"),
    STAMP: t("codes.kinds.STAMP"),
    OTHER: t("codes.kinds.OTHER"),
  }
  const directions: Record<string, string> = {
    SALES: t("codes.directions.SALES"),
    PURCHASES: t("codes.directions.PURCHASES"),
    BOTH: t("codes.directions.BOTH"),
    PAYROLL: t("codes.directions.PAYROLL"),
  }
  const behaviors: Record<string, string> = {
    ADDED: t("codes.behaviors.ADDED"),
    INCLUDED: t("codes.behaviors.INCLUDED"),
    WITHHELD: t("codes.behaviors.WITHHELD"),
    EXEMPT: t("codes.behaviors.EXEMPT"),
    ZERO_RATED: t("codes.behaviors.ZERO_RATED"),
  }
  const withholdingBases: Record<string, string> = {
    NET: t("codes.withholdingBases.NET"),
    GROSS: t("codes.withholdingBases.GROSS"),
  }
  const classKinds: Record<string, string> = {
    ITEM: t("classes.kinds.ITEM"),
    PARTY: t("classes.kinds.PARTY"),
  }
  const groupBases: Record<string, string> = {
    NET: t("groups.bases.NET"),
    NET_PLUS_PREVIOUS: t("groups.bases.NET_PLUS_PREVIOUS"),
  }
  const documentTypes: Record<string, string> = {
    SALES_ORDER: t("rules.documentTypes.SALES_ORDER"),
    SALES_INVOICE: t("rules.documentTypes.SALES_INVOICE"),
    SALES_CREDIT_NOTE: t("rules.documentTypes.SALES_CREDIT_NOTE"),
    PURCHASE_ORDER: t("rules.documentTypes.PURCHASE_ORDER"),
    PURCHASE_RECEIPT: t("rules.documentTypes.PURCHASE_RECEIPT"),
    VENDOR_BILL: t("rules.documentTypes.VENDOR_BILL"),
    SUPPLIER_CREDIT_NOTE: t("rules.documentTypes.SUPPLIER_CREDIT_NOTE"),
    EXPENSE: t("rules.documentTypes.EXPENSE"),
  }
  const roundingModes: Record<string, string> = {
    PER_LINE: t("policy.roundingModes.PER_LINE"),
    PER_DOCUMENT: t("policy.roundingModes.PER_DOCUMENT"),
  }
  const partyTypes: Record<string, string> = {
    CUSTOMER: t("profiles.partyTypes.CUSTOMER"),
    VENDOR: t("profiles.partyTypes.VENDOR"),
  }
  const statuses: Record<string, string> = {
    DRAFT: t("common.draft"),
    ACTIVE: t("common.active"),
    INACTIVE: t("common.inactive"),
  }

  return {
    kinds,
    directions,
    behaviors,
    withholdingBases,
    classKinds,
    groupBases,
    documentTypes,
    roundingModes,
    partyTypes,
    statuses,
  }
}
