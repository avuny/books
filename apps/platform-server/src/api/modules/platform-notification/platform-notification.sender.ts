/**
 * Delivery is pluggable (Q24): anything that implements `NotificationSender` can deliver. v1 ships
 * a Resend adapter that reads its key from the Worker environment; with no key it reports that
 * email is not configured instead of pretending to send.
 */
export interface OutgoingMessage {
  to: string
  subject: string
  body: string
}

export interface NotificationSender {
  send(message: OutgoingMessage): Promise<void>
}

export class ResendFetchSender implements NotificationSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string
  ) {}

  async send(m: OutgoingMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: this.from,
        to: [m.to],
        subject: m.subject,
        text: m.body,
      }),
    })
    if (!res.ok) throw new Error(`Email provider answered ${res.status}`)
  }
}

export class UnconfiguredSender implements NotificationSender {
  async send(): Promise<void> {
    throw new Error("Email delivery is not configured")
  }
}

export const senderFromEnv = (
  env: Record<string, string | undefined> = typeof process !== "undefined"
    ? process.env
    : {}
): NotificationSender =>
  env.RESEND_API_KEY && env.EMAIL_FROM
    ? new ResendFetchSender(env.RESEND_API_KEY, env.EMAIL_FROM)
    : new UnconfiguredSender()
