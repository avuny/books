/**
 * The only file in this module that knows the generated API client (@/api).
 * It returns plain values and hides the response envelope.
 */
import { useQueryClient } from "@tanstack/react-query"

import {
  getGetBillingOverviewQueryKey,
  useCancelBillingSubscription,
  useResumeBillingSubscription,
  useGetBillingOverview,
  useGetOrganization,
  useGetBillingReceipt,
  useListBillingPlans,
  useStartGatewayCheckout,
  useStartTransferCheckout,
  useSubmitBillingTransfer,
} from "@/api"

export type BuyerInterval = "monthly" | "yearly"

export interface BillingPrice {
  currency: string
  interval: BuyerInterval
  amountMinor: number
}
export interface BillingPlanView {
  id: string
  name: string
  tier: number
  prices: BillingPrice[]
}
export interface BillingInvoiceView {
  id: string
  number: string | null
  status: "draft" | "open" | "paid" | "void" | "uncollectible"
  currency: string
  totalMinor: number
  planName: string | null
  transferStatus: "pending" | "succeeded" | "rejected" | null
  transferRejectReason: string | null
}
export interface BankDetailsView {
  bankName: string
  accountName: string
  accountNumber: string
  iban?: string
  swift?: string
  instructions?: string
}
export interface BillingProviderView {
  code: string
  name: string
  kind: "redirect" | "manual_transfer"
  /** Currencies this provider accepts; empty means any. */
  currencies: string[]
}
export interface BillingOverviewView {
  subscription: {
    planId: string
    planName: string
    status: string
    currentPeriodEnd: string | null
    trialEndsAt: string | null
    /** When a trial lapsed without payment (#1922); null for a plan that was cancelled rather than a trial. */
    trialLapsedAt: string | null
    graceEndsAt: string | null
    cancelAtPeriodEnd: boolean
  } | null
  invoices: BillingInvoiceView[]
  bankTransfer: BankDetailsView | null
  providers: BillingProviderView[]
}

export function useBillingData(orgId: string) {
  const overview = useGetBillingOverview(orgId)
  const plans = useListBillingPlans()
  return {
    isLoading: overview.isLoading || plans.isLoading,
    isError: overview.isError || plans.isError,
    overview: overview.data?.data as BillingOverviewView | undefined,
    plans: (plans.data?.data?.plans ?? []) as BillingPlanView[],
  }
}

/** For the page banner: quiet (no retry, cached) so people without billing access just see nothing. */
export function useBillingSubscription(orgId: string) {
  const q = useGetBillingOverview(orgId, {
    query: { retry: false, staleTime: 5 * 60_000 },
  })
  return (q.data?.data as BillingOverviewView | undefined)?.subscription
}

/**
 * For the page banner (#2268): the organisation status (`active` / `suspended` / `closed`), the
 * field the server derives the suspended access state from, so a suspended organisation is not
 * told to renew. Quiet like the subscription read; `undefined` while loading or on error, which
 * leaves the subscription sentence as it was.
 */
export function useOrganizationStatus(orgId: string) {
  const q = useGetOrganization(orgId, {
    query: { retry: false, staleTime: 5 * 60_000 },
  })
  return (q.data?.data as { status?: string } | undefined)?.status
}

export function useBillingActions(orgId: string) {
  const qc = useQueryClient()
  const refresh = () =>
    qc.invalidateQueries({ queryKey: getGetBillingOverviewQueryKey(orgId) })
  const gateway = useStartGatewayCheckout()
  const transfer = useStartTransferCheckout({
    mutation: { onSuccess: refresh },
  })
  const submit = useSubmitBillingTransfer({ mutation: { onSuccess: refresh } })
  const cancel = useCancelBillingSubscription({
    mutation: { onSuccess: refresh },
  })
  const resume = useResumeBillingSubscription({
    mutation: { onSuccess: refresh },
  })

  return {
    pending:
      gateway.isPending ||
      transfer.isPending ||
      submit.isPending ||
      cancel.isPending ||
      resume.isPending,
    error:
      gateway.error ??
      transfer.error ??
      submit.error ??
      cancel.error ??
      resume.error,
    async cancelPlan() {
      await cancel.mutateAsync({ orgId })
    },
    async resumePlan() {
      await resume.mutateAsync({ orgId })
    },
    /** Resolves with the URL to send the buyer to. */
    async payWithGateway(o: {
      planId: string
      currency: string
      interval: BuyerInterval
      provider: string
    }): Promise<string> {
      const res = await gateway.mutateAsync({ orgId, data: o })
      return res.data.redirectUrl
    },
    async startTransfer(o: {
      planId: string
      currency: string
      interval: BuyerInterval
    }) {
      await transfer.mutateAsync({ orgId, data: o })
    },
    async submitTransfer(o: {
      invoiceId: string
      reference: string
      proofUrl?: string
    }) {
      await submit.mutateAsync({
        orgId,
        invoiceId: o.invoiceId,
        data: { reference: o.reference, proofUrl: o.proofUrl || undefined },
      })
    },
  }
}

export interface BillingReceiptView {
  number: string | null
  currency: string
  subtotalMinor: number
  taxMinor: number
  totalMinor: number
  issuedAt: string | null
  paidAt: string | null
  planName: string | null
  paymentMethod: string | null
  paymentReference: string | null
  buyer: { name: string; code: string }
  seller: {
    legalName?: string
    taxNumber?: string
    address?: string
    email?: string
    phone?: string
    footerNote?: string
  }
  lines: {
    description: string
    quantity: number
    unitAmountMinor: number
    amountMinor: number
  }[]
}

/** Loads the receipt only while its dialog is open. */
export function useBillingReceipt(
  orgId: string,
  invoiceId: string,
  enabled: boolean
) {
  const q = useGetBillingReceipt(orgId, invoiceId, {
    query: { enabled, retry: false },
  })
  return {
    isLoading: q.isLoading,
    isError: q.isError,
    receipt: q.data?.data as BillingReceiptView | undefined,
  }
}
