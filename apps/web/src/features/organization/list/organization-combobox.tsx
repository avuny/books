import { useEffect, useState } from "react"
import { Building2Icon, PlusCircleIcon } from "lucide-react"
import type { OrganizationDto } from "@avuny/contracts/organization"

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
} from "@workspace/ui/components/combobox"
import { cn } from "@workspace/ui/lib/utils"

export type OrganizationComboboxCopy = {
  placeholder: string
  searchPlaceholder: string
  noResults: string
  createAction: string
}

type OrganizationComboboxProps = {
  organizations: OrganizationDto[]
  selectedOrgId?: string
  copy: OrganizationComboboxCopy
  onSelect: (orgId: string) => void
  onCreate: () => void
  className?: string
  disabled?: boolean
}

export function OrganizationCombobox({
  organizations,
  selectedOrgId,
  copy,
  onSelect,
  onCreate,
  className,
  disabled = false,
}: OrganizationComboboxProps) {
  const selectedOrg = organizations.find((o) => o.id === selectedOrgId)
  const [inputValue, setInputValue] = useState(
    selectedOrg ? selectedOrg.name : ""
  )

  useEffect(() => {
    if (selectedOrg) {
      setInputValue(selectedOrg.name)
    } else if (!selectedOrgId) {
      setInputValue("")
    }
  }, [selectedOrg, selectedOrgId])

  const handleValueChange = (val: string | null) => {
    if (!val) return
    if (val === "__create__") {
      onCreate()
      return
    }
    const matched = organizations.find((o) => o.id === val)
    if (matched) {
      setInputValue(matched.name)
      onSelect(matched.id)
    }
  }

  return (
    // The combobox fills the width its container gives it and never more (#1920): the sidebar
    // head is narrower than the 16rem this control used to demand at `sm`, so a fixed width
    // overflowed the sidebar. Call sites that want a fixed width say so on the wrapper.
    <div className={cn("min-w-0", className)}>
      <Combobox
        value={selectedOrgId ?? null}
        onValueChange={handleValueChange}
        // The root owns the filter query, so it has to be told the text is the organisation's
        // name: left to derive it, it starts from the selected id (the list has not loaded on
        // first render, so no label resolves) and the open popup filters every organisation
        // out by that id. Naming the label per id makes the query the name the input shows,
        // which the root recognises as the selection and does not filter by.
        inputValue={inputValue}
        onInputValueChange={(value) => setInputValue(value)}
        itemToStringLabel={(orgId) =>
          orgId === "__create__"
            ? copy.createAction
            : (organizations.find((o) => o.id === orgId)?.name ?? orgId)
        }
        disabled={disabled}
      >
        <ComboboxInput
          placeholder={copy.searchPlaceholder || copy.placeholder}
          showTrigger
          triggerLabel={copy.placeholder}
          disabled={disabled}
          className="w-full min-w-0"
        />

        <ComboboxContent
          align="start"
          className="w-(--anchor-width) max-w-(--available-width)"
        >
          <ComboboxList>
            <ComboboxEmpty>{copy.noResults}</ComboboxEmpty>

            {organizations.map((org) => (
              <ComboboxItem
                key={org.id}
                value={org.id}
                className="flex items-center justify-between gap-2 py-2"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Building2Icon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate font-medium text-foreground">
                    {org.name}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">
                  {org.code}
                </span>
              </ComboboxItem>
            ))}

            <ComboboxSeparator />

            <ComboboxItem
              value="__create__"
              className="flex cursor-pointer items-center gap-2 py-2 font-medium text-primary hover:text-primary"
            >
              <PlusCircleIcon className="size-4 shrink-0 text-primary" />
              <span className="truncate">{copy.createAction}</span>
            </ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </div>
  )
}
