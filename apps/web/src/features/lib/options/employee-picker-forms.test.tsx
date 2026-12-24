import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"
import type { ReactElement } from "react"

import type {
  AsyncComboboxCopy,
  AsyncOptionsSource,
} from "@workspace/ui/blocks/form"

import { ChecklistInstanceForm } from "../../onboarding-module/forms/checklist-instance-form"
import { FinalSettlementLineForm } from "../../onboarding-module/forms/final-settlement-line-form"
import { getCreateFinalSettlementLineDefaults } from "../../onboarding-module/forms/final-settlement-line-form-schema"
import type { FinalSettlementLineFormCopy } from "../../onboarding-module/forms/final-settlement-line-form-types"
import { getCreateChecklistInstanceDefaults } from "../../onboarding-module/forms/checklist-instance-form-schema"
import { FinalSettlementForm } from "../../onboarding-module/forms/final-settlement-form"
import { getCreateFinalSettlementDefaults } from "../../onboarding-module/forms/final-settlement-form-schema"
import { FeedbackRequestForm } from "../../performance-module/forms/feedback-request-form"
import { getCreateFeedbackRequestDefaults } from "../../performance-module/forms/feedback-request-form-schema"

// #1340: create dialogs must choose the employee/respondent from a
// searchable picker (AsyncComboboxField), never a raw UUID typed into a
// plain text box. These render the pure forms with a stub options source
// and assert combobox markup on the employee/respondent field.

const source: AsyncOptionsSource = {
  options: [{ id: "emp-1", name: "Mona" }],
  isLoading: false,
  isSearching: false,
  isError: false,
  hasNextPage: false,
  isFetchingNextPage: false,
  fetchNextPage: () => {},
  retry: () => {},
  search: "",
  onSearchChange: () => {},
  onOpenChange: () => {},
}

const comboboxCopy: AsyncComboboxCopy = {
  loading: "Loading",
  loadingMore: "Loading more",
  empty: "No results",
  error: "Failed to load",
  retry: "Retry",
}

function comboboxCount(html: string): number {
  return html.split('role="combobox"').length - 1
}

function render(element: ReactElement): string {
  return renderToString(element)
}

describe("#1340 employee picker forms", () => {
  it("new checklist: employee is a combobox next to the template picker", () => {
    const html = render(
      <ChecklistInstanceForm
        copy={{
          validation: {
            dateFormat: "date",
            employeeRequired: "Choose an employee",
            templateRequired: "Choose a template",
          },
          title: "New checklist",
          description: "Start a checklist",
          template: { label: "Template", placeholder: "Select a template" },
          employee: { label: "Employee", placeholder: "Select an employee" },
          startDate: { label: "Start date", placeholder: "" },
          dueDate: { label: "Due date", placeholder: "" },
          submit: "Create",
          submitting: "Creating",
        }}
        defaultValues={getCreateChecklistInstanceDefaults()}
        templateSource={source}
        templateCombobox={comboboxCopy}
        employeeSource={source}
        employeeCombobox={comboboxCopy}
        onSubmit={() => {}}
        isPending={false}
      />
    )
    expect(html).toContain('id="employeeId"')
    expect(html).toContain('placeholder="Select an employee"')
    // Template picker + employee picker.
    expect(comboboxCount(html)).toBeGreaterThanOrEqual(2)
  })

  it("new final settlement: employee is a combobox", () => {
    const html = render(
      <FinalSettlementForm
        copy={{
          title: "New final settlement",
          description: "Settle a leaver",
          employee: { label: "Employee", placeholder: "Select an employee" },
          submit: "Create",
          submitting: "Creating",
        }}
        defaultValues={getCreateFinalSettlementDefaults()}
        employeeSource={source}
        employeeCombobox={comboboxCopy}
        onSubmit={() => {}}
        isPending={false}
      />
    )
    expect(html).toContain('id="employeeId"')
    expect(html).toContain('placeholder="Select an employee"')
    expect(comboboxCount(html)).toBeGreaterThanOrEqual(1)
  })

  // #2049: the settlement line's `sourceId` is polymorphic with
  // `sourceType`, so the picker exists only for the types the caller
  // supplies a source for. Loans and advances now have options endpoints;
  // MANUAL has no source row, so it keeps the text field.
  const lineCopy: FinalSettlementLineFormCopy = {
    validation: {
      amountIntegerMinorUnits: "Whole minor units",
      labelRequired: "A label is required",
    },
    title: "Add a line",
    description: "One line of the settlement",
    kind: { label: "Kind", placeholder: "Choose a kind" },
    kindOptions: [{ value: "OTHER_EARNING", label: "Other earning" }],
    sourceType: { label: "Source type", placeholder: "Choose a type" },
    sourceTypeOptions: [
      { value: "LOAN", label: "Loan" },
      { value: "MANUAL", label: "Manual" },
    ],
    sourceId: { label: "Source", placeholder: "Select a loan" },
    label: { label: "Label", placeholder: "Label" },
    amountMinor: { label: "Amount", placeholder: "0" },
    balanceHalfUnits: { label: "Balance", placeholder: "0" },
    isPayable: { label: "Payable" },
    note: { label: "Note", placeholder: "Note" },
    sortOrder: { label: "Sort order", placeholder: "1" },
    submit: "Add",
    submitting: "Adding",
  }

  it("settlement line: a supplied loan source turns sourceId into a picker", () => {
    const withSource = render(
      <FinalSettlementLineForm
        copy={lineCopy}
        defaultValues={{
          ...getCreateFinalSettlementLineDefaults(),
          sourceType: "LOAN",
        }}
        onSubmit={() => {}}
        isPending={false}
        sourceOptions={{ comboboxCopy, sources: { LOAN: source } }}
      />
    )
    const withoutSource = render(
      <FinalSettlementLineForm
        copy={lineCopy}
        defaultValues={{
          ...getCreateFinalSettlementLineDefaults(),
          sourceType: "MANUAL",
        }}
        onSubmit={() => {}}
        isPending={false}
      />
    )
    // The picker is the combobox input itself; the fallback is a plain text
    // input on the same field, so the assertion has to name which one it is.
    expect(withSource).toMatch(/id="sourceId"[^>]*role="combobox"/)
    expect(withSource).toContain('placeholder="Select a loan"')
    expect(withoutSource).toContain('id="sourceId"')
    expect(withoutSource).not.toMatch(/id="sourceId"[^>]*role="combobox"/)
  })

  it("new feedback request: respondent is a combobox", () => {
    const html = render(
      <FeedbackRequestForm
        copy={{
          title: "Request feedback",
          description: "Ask a respondent",
          respondent: {
            label: "Respondent",
            placeholder: "Select an employee",
          },
          isAnonymous: { label: "Anonymous" },
          submit: "Send",
          submitting: "Sending",
        }}
        defaultValues={getCreateFeedbackRequestDefaults()}
        respondentSource={source}
        respondentCombobox={comboboxCopy}
        onSubmit={() => {}}
        isPending={false}
      />
    )
    expect(html).toContain('id="respondentId"')
    expect(html).toContain('placeholder="Select an employee"')
    expect(comboboxCount(html)).toBeGreaterThanOrEqual(1)
  })
})
