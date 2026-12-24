import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

import { useTaxClasses } from "./tax-api.js"
import { taxDisplayName, type TaxNameFields } from "./tax-name"

/**
 * The tax classes an organization has, as a combobox source (#1654).
 *
 * The list is small and does not paginate: the classes endpoint returns them
 * all, ordered by kind then code. Filtering happens here rather than on the
 * server, and the label is the class's name in the reader's language with its
 * code, so two classes with the same name stay distinguishable.
 */
/**
 * One class as a combobox option: its name in the reader's language with its
 * code, so two classes that share a name stay distinguishable. Used for the
 * list and for the already-selected value an edit form opens on.
 */
export function formatTaxClassOption(
  taxClass: { id: string; code: string } & TaxNameFields,
  language: string = "en"
): { id: string; name: string } {
  return {
    id: taxClass.id,
    name: `${taxDisplayName(taxClass, language)} (${taxClass.code})`,
  }
}

export function useTaxClassOptions(
  orgId: string,
  language?: string
): AsyncOptionsSource {
  const { i18n } = useTranslation()
  const locale = language ?? i18n.language
  const [search, setSearch] = useState("")
  const { classes, query } = useTaxClasses(orgId)

  const allOptions = useMemo(
    () =>
      classes
        .filter((taxClass) => taxClass.isActive)
        .map((taxClass) => formatTaxClassOption(taxClass, locale)),
    [classes, locale]
  )

  const options = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return allOptions
    return allOptions.filter((option) =>
      option.name.toLowerCase().includes(needle)
    )
  }, [allOptions, search])

  return {
    options,
    isLoading: query.isLoading && allOptions.length === 0,
    isSearching: false,
    isError: query.isError,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: () => {},
    retry: () => void query.refetch(),
    search,
    onSearchChange: setSearch,
    onOpenChange: (open) => {
      if (!open) setSearch("")
    },
  }
}
