/**
 * Template definitions live in code: which keys exist, the variables each may use, and a starter
 * default per locale (the seed). Admins override the text as data; they cannot add keys or variables.
 */
export type Locale = "en" | "ar"

export interface TemplateDefinition {
  key: string
  description: string
  variables: readonly string[]
  /** Values shown in the admin preview. */
  sample: Record<string, string>
  defaults: Record<Locale, { subject: string; body: string }>
}

const VARS = ["orgName", "planName", "daysLeft", "amount", "link"] as const

export const TEMPLATE_DEFINITIONS: readonly TemplateDefinition[] = [
  {
    key: "trial.ending_reminder",
    description: "Sent to the owner before a trial ends.",
    variables: VARS,
    sample: {
      orgName: "Acme Trading",
      planName: "Pro",
      daysLeft: "3",
      amount: "EGP 499",
      link: "https://app.example.com/billing",
    },
    defaults: {
      en: {
        subject: "Your {{planName}} trial ends in {{daysLeft}} days",
        body: "Hello,\n\nThe {{planName}} trial for {{orgName}} ends in {{daysLeft}} days. Choose how to continue here: {{link}}",
      },
      ar: {
        subject: "تنتهي تجربتك لباقة {{planName}} خلال {{daysLeft}} أيام",
        body: "مرحبا،\n\nتنتهي التجربة المجانية لباقة {{planName}} الخاصة بـ {{orgName}} خلال {{daysLeft}} أيام. اختر طريقة المتابعة من هنا: {{link}}",
      },
    },
  },
  {
    key: "subscription.renewal_reminder",
    description: "Sent to the owner before a subscription renews.",
    variables: VARS,
    sample: {
      orgName: "Acme Trading",
      planName: "Pro",
      daysLeft: "7",
      amount: "EGP 499",
      link: "https://app.example.com/billing",
    },
    defaults: {
      en: {
        subject: "{{orgName}} renews in {{daysLeft}} days",
        body: "Hello,\n\nYour {{planName}} subscription for {{orgName}} renews in {{daysLeft}} days. Manage it here: {{link}}",
      },
      ar: {
        subject: "يتجدد اشتراك {{orgName}} خلال {{daysLeft}} أيام",
        body: "مرحبا،\n\nيتجدد اشتراك باقة {{planName}} الخاص بـ {{orgName}} خلال {{daysLeft}} أيام. يمكنك إدارته من هنا: {{link}}",
      },
    },
  },
  {
    key: "payment.failed",
    description:
      "Sent when a payment fails and the subscription goes past due.",
    variables: VARS,
    sample: {
      orgName: "Acme Trading",
      planName: "Pro",
      daysLeft: "7",
      amount: "EGP 499",
      link: "https://app.example.com/billing",
    },
    defaults: {
      en: {
        subject: "Payment failed for {{orgName}}",
        body: "Hello,\n\nWe could not collect {{amount}} for {{planName}}. Update your payment method within {{daysLeft}} days to keep full access: {{link}}",
      },
      ar: {
        subject: "فشلت عملية الدفع لـ {{orgName}}",
        body: "مرحبا،\n\nتعذر تحصيل {{amount}} لباقة {{planName}}. حدّث طريقة الدفع خلال {{daysLeft}} أيام للحفاظ على الوصول الكامل: {{link}}",
      },
    },
  },
] as const

export const findDefinition = (key: string) =>
  TEMPLATE_DEFINITIONS.find((d) => d.key === key)
