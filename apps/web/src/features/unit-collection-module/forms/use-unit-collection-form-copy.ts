import { useTranslation } from "react-i18next"

import { useAsyncComboboxCopy } from "../../lib/options/use-async-combobox-copy"
import { useUnitOptions } from "../unit-collection-api"
import type {
  ExtraUnitPickerConfig,
  UnitCollectionFormCopy,
  UnitPicker,
} from "./unit-collection-form-types"

/** Builds the localized strings for the create or update form. */
export function useUnitCollectionFormCopy(
  mode: "create" | "update"
): UnitCollectionFormCopy {
  const { t } = useTranslation("unit-collection")

  return {
    validation: {
      baseUnitRequired: t("validation.baseUnitRequired"),
      tooManyUnits: t("validation.tooManyUnits"),
    },
    title: t(`${mode}.title`),
    description: t(`${mode}.description`),
    name: {
      label: t("fields.name.label"),
      placeholder: t("fields.name.placeholder"),
    },
    baseUnit: {
      label: t("fields.baseUnit.label"),
      placeholder: t("fields.baseUnit.placeholder"),
    },
    baseUnitLocked: t("fields.baseUnit.locked"),
    lockedHint: mode === "update" ? t("update.lockedHint") : undefined,
    extraUnits: {
      label: t("fields.extraUnits.label"),
      description: t("fields.extraUnits.description"),
      empty: t("fields.extraUnits.empty"),
      add: t("fields.extraUnits.add"),
      remove: t("fields.extraUnits.remove"),
      pickBaseFirst: t("fields.extraUnits.pickBaseFirst"),
      unit: {
        label: t("fields.unit.label"),
        placeholder: t("fields.unit.placeholder"),
      },
      conversion: {
        amount: {
          label: t("fields.conversion.amount.label"),
          placeholder: t("fields.conversion.amount.placeholder"),
        },
        directionLabel: t("fields.conversion.directionLabel"),
        formatPerUnit: (labels) => t("fields.conversion.perUnit", labels),
        formatPerBase: (labels) => t("fields.conversion.perBase", labels),
        unitFallback: t("fields.conversion.unitFallback"),
        baseFallback: t("fields.conversion.baseFallback"),
        amountFallback: t("fields.conversion.amountFallback"),
      },
    },
    submitLabel: t(`${mode}.submitLabel`),
    submittingLabel: t(`${mode}.submittingLabel`),
  }
}

/** Async combobox pieces for a unit picker; `sameTypeAs` narrows it to one unit type. */
export function useUnitPicker(
  orgId: string,
  filter: { sameTypeAs?: string } = {}
): UnitPicker {
  return {
    copy: useAsyncComboboxCopy(),
    source: useUnitOptions(orgId, filter),
  }
}

/**
 * Config for the extra-unit picker rows. Pass this to `UnitCollectionExtraUnitsField`
 * so each row creates its own independent AsyncOptionsSource.
 * Units of any type are allowed — conversions are product-specific scalar multipliers.
 */
export function useExtraUnitPickerConfig(orgId: string): ExtraUnitPickerConfig {
  return {
    orgId,
    copy: useAsyncComboboxCopy(),
  }
}
