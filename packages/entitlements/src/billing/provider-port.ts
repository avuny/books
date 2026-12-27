/**
 * The billing provider port (S6-01, SPEC 6.1). Adapters (Paymob, Stripe, manual transfer, any later
 * gateway) implement `BillingProvider` and turn their own webhooks into the same `ProviderEvent`
 * shapes, so the state machine, the resolver and the webhook route never know which gateway it is.
 * This file has no HTTP, no SDK and no app imports.
 */

/** Normalized event every adapter produces. Times are when the gateway says it happened. */
export type ProviderEvent =
  | (ProviderEventBase<"payment_succeeded"> & {
      /** Recurring gateways give the paid period; one-off checkouts leave it to the invoice. */
      periodStart?: Date
      periodEnd?: Date
      amountMinor?: number
      currency?: string
    })
  | (ProviderEventBase<"payment_failed"> & { reason?: string })
  | ProviderEventBase<"subscription_canceled">
  | (ProviderEventBase<"refund_succeeded"> & {
      amountMinor: number
      currency: string
    })

interface ProviderEventBase<T extends string> {
  type: T
  /** Unique per provider. The ledger is unique on `(provider, eventId)`. */
  eventId: string
  /** The gateway's id for the subscription this event is about (recurring gateways). */
  providerSubscriptionRef?: string
  /**
   * The gateway's id for the one-off payment or checkout session this event is about. It equals the
   * `providerSessionRef` the adapter returned from `createCheckout`, so the event finds its payment.
   */
  providerPaymentRef?: string
  occurredAt: Date
}

export interface CheckoutRequest {
  orgId: string
  planId: string
  /** Gateway-side price id from `plan_price_provider_refs`. */
  priceRef: string
  currency: string
  successUrl: string
  cancelUrl: string
  /** Our invoice this checkout pays, and what it costs now (the gateway charges this amount). */
  invoiceId?: string
  amountMinor?: number
  description?: string
  /** Who is paying, for gateways that require billing data. */
  buyer?: { name?: string; email?: string; phone?: string; country?: string }
}

export interface CheckoutSession {
  url: string
  providerSessionRef: string
}

export interface RefundRequest {
  providerPaymentRef: string
  amountMinor: number
  currency: string
  reason: string
  /** Same key on retry means the same refund (PA-R12). */
  idempotencyKey: string
}

export interface BillingProvider {
  readonly code: string
  /**
   * What this adapter can actually do, advertised up front so callers never discover a
   * missing capability by calling it. Absent means the port's full surface.
   */
  readonly capabilities?: { refund: boolean }
  createCheckout(req: CheckoutRequest): Promise<CheckoutSession>
  cancel(providerSubscriptionRef: string, immediately: boolean): Promise<void>
  refund(req: RefundRequest): Promise<{ providerRefundRef: string }>
  /**
   * Verify the signature over the RAW body and return the normalized events. Throws when the
   * signature is bad. Never trusts a parsed body.
   */
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>
  ): Promise<ProviderEvent[]>
}

/** What a checkout is for, used to choose among the enabled gateways. */
export interface ProviderContext {
  country?: string | null
  currency?: string | null
}

export interface ProviderRow {
  code: string
  environment: "test" | "live"
  isEnabled: boolean
  sort: number
  countries: string[]
  currencies: string[]
}

/** Empty country or currency lists mean "all" (SPEC Q25). */
export const providerMatches = (
  row: ProviderRow,
  ctx: ProviderContext
): boolean =>
  row.isEnabled &&
  (row.countries.length === 0 ||
    (!!ctx.country && row.countries.includes(ctx.country))) &&
  (row.currencies.length === 0 ||
    (!!ctx.currency && row.currencies.includes(ctx.currency)))

/**
 * Adapters register by code. Which gateways are on, in which environment and for which countries
 * and currencies is data (`payment_providers`); the registry only joins that data to code.
 */
export class BillingProviderRegistry {
  private readonly adapters = new Map<string, BillingProvider>()

  register(adapter: BillingProvider): this {
    if (this.adapters.has(adapter.code))
      throw new Error(`Provider ${adapter.code} is already registered`)
    this.adapters.set(adapter.code, adapter)
    return this
  }

  get(code: string): BillingProvider | undefined {
    return this.adapters.get(code)
  }

  /** Enabled gateways for this context, in admin order, that also have an adapter in code. */
  enabled(
    rows: ProviderRow[],
    environment: "test" | "live",
    ctx: ProviderContext
  ): BillingProvider[] {
    return rows
      .filter((r) => r.environment === environment && providerMatches(r, ctx))
      .sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code))
      .map((r) => this.adapters.get(r.code))
      .filter((a): a is BillingProvider => !!a)
  }
}
