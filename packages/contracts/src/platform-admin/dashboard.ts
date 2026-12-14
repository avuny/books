import { z } from "@avuny/zod"

/**
 * Platform dashboard metrics (PLATFORM-ADMIN-SPEC 5.1, A7-01). Counts and totals over tables that
 * already exist: no tenant business data (PA-R14), nothing read from a payment provider, so manual
 * transfer customers count like everyone else.
 */
export const PlatformDashboardSchema = z.object({
  generatedAt: z.string().datetime(),
  /** Paying and trialing subscriptions, by plan. */
  activeSubscriptions: z.array(
    z.object({
      planCode: z.string(),
      planName: z.string(),
      count: z.number().int(),
    })
  ),
  trials: z.object({
    running: z.number().int(),
    endedLast30Days: z.number().int(),
    convertedLast30Days: z.number().int(),
  }),
  churn: z.object({
    endedLast30Days: z.number().int(),
    liveAtWindowStart: z.number().int(),
    /** ended / liveAtWindowStart, or null when nothing was live at the window start. */
    rate: z.number().nullable(),
  }),
  failedPayments: z.object({
    last7Days: z.number().int(),
    byCurrency: z.array(
      z.object({
        currency: z.string(),
        count: z.number().int(),
        amountMinor: z.number(),
      })
    ),
  }),
  renewals: z.object({
    next30Days: z.number().int(),
    nextAt: z.string().datetime().nullable(),
  }),
  mrr: z.array(
    z.object({
      currency: z.string(),
      amountMinor: z.number(),
      subscriptions: z.number().int(),
    })
  ),
  jobs: z.object({
    failing: z.array(
      z.object({
        key: z.string(),
        lastRunAt: z.string().datetime().nullable(),
        error: z.string().nullable(),
      })
    ),
  }),
  providerEvents: z.object({
    unprocessed: z.number().int(),
    oldestReceivedAt: z.string().datetime().nullable(),
  }),
})

export type PlatformDashboard = z.infer<typeof PlatformDashboardSchema>
