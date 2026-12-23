import { describe, expect, it } from "vitest"
import { renderToString } from "react-dom/server"

import type {
  AsyncComboboxCopy,
  AsyncOptionsSource,
} from "@workspace/ui/blocks/form"

import { PayoutForm } from "../../expenses-module/forms/payout-form"
import { getPayoutDefaults } from "../../expenses-module/forms/payout-form-schema"
import type { PayoutFormCopy } from "../../expenses-module/forms/payout-form-types"

// #2049: a payout's `paymentAccountId` becomes a picker when the caller
// supplies the accounting options source, and stays a typed id when it does
// not. The form fetches nothing either way.

const source: AsyncOptionsSource = {
  options: [{ id: "acc-1", name: "Main cash box — 1190" }],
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

const copy: PayoutFormCopy = {
  title: "Reimburse",
  description: "Pay the claim out",
  validation: {
    employeeRequired: "Choose an employee",
    currencyCode: "Currency",
    amountNumber: "Amount must be a number",
    amountPositive: "Amount must be positive",
    purposeLength: "Purpose",
    codeLength: "Code",
    nameLength: "Name",
    descriptionTooLong: "Description too long",
    mappingKeyTooLong: "Mapping",
    thresholdPositive: "Threshold",
    categoryRequired: "Choose a category",
    dateRequired: "Date",
    descriptionLength: "Description",
    lineRequired: "Add a line",
    linesTooMany: "Too many lines",
    noteTooLong: "Note too long",
    principalNumber: "Principal",
    principalPositive: "Principal must be positive",
    installmentsWhole: "Installments",
    installmentsRange: "Installments range",
    firstDueDateRequired: "First due date",
    paymentAccountId: "Choose a payment account",
  },
  method: { label: "Method", placeholder: "Choose a method" },
  cashOption: "Cash",
  bankOption: "Bank",
  paymentAccountId: {
    label: "Payment account",
    placeholder: "Select a payment account",
  },
  submitLabel: "Pay",
  submittingLabel: "Paying",
  cancelLabel: "Cancel",
}

describe("#2049 payout payment-account picker", () => {
  it("is a combobox when the caller supplies the source", () => {
    const html = renderToString(
      <PayoutForm
        copy={copy}
        defaultValues={getPayoutDefaults()}
        serverError={null}
        isSubmitting={false}
        onSubmit={() => {}}
        paymentAccountSource={source}
        paymentAccountCombobox={comboboxCopy}
      />,
    )
    expect(html).toMatch(/id="paymentAccountId"[^>]*role="combobox"/)
    expect(html).toContain('placeholder="Select a payment account"')
  })

  it("stays a typed id when no source is supplied", () => {
    const html = renderToString(
      <PayoutForm
        copy={copy}
        defaultValues={getPayoutDefaults()}
        serverError={null}
        isSubmitting={false}
        onSubmit={() => {}}
      />,
    )
    expect(html).toContain('id="paymentAccountId"')
    expect(html).not.toMatch(/id="paymentAccountId"[^>]*role="combobox"/)
  })
})
