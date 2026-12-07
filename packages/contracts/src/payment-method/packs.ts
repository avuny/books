import type { PaymentAccountKind } from "../payment-account/index.js"
import type {
  PaymentMethodChannel,
  PaymentMethodConfirmationPolicy,
  PaymentMethodDirection,
  PaymentMethodFamily,
  PaymentMethodLegacyMethod,
} from "./constants.js"

/**
 * Country method packs (Treasury SPEC 2.6, 10.1): the suggested method definitions
 * for a country, as data. Adding a country means adding a pack here (rows in the
 * database plus these definitions) and its labels — never a code path, an enum
 * value or a migration (SPEC 5.2). The seed syncs these definitions into
 * `payment_method_definitions`; organisations then enable and tune their own copy.
 *
 * `legacyMethod` is the honest projection onto the legacy cash/bank enums, or null
 * where no equivalent exists (see rules.ts `resolveLegacyMethod`).
 */
export interface PaymentMethodPackEntry {
  methodKey: string
  family: PaymentMethodFamily
  direction: PaymentMethodDirection
  channels: readonly PaymentMethodChannel[]
  labelEn: string
  labelAr: string
  referenceRequired: boolean
  confirmationPolicy: PaymentMethodConfirmationPolicy
  eligibleAccountKinds: readonly PaymentAccountKind[]
  legacyMethod: PaymentMethodLegacyMethod | null
  providerKey: string | null
}

export interface PaymentMethodPack {
  /** ISO alpha-2, or null for the generic pack offered to every organisation. */
  countryCode: string | null
  methods: readonly PaymentMethodPackEntry[]
}

const ALL_CHANNELS = ["pos", "web", "back_office", "portal"] as const

export const GENERIC_PAYMENT_METHOD_PACK: PaymentMethodPack = {
  countryCode: null,
  methods: [
    {
      methodKey: "cash",
      family: "cash",
      direction: "both",
      channels: ALL_CHANNELS,
      labelEn: "Cash",
      labelAr: "نقدًا",
      referenceRequired: false,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["cash"],
      legacyMethod: "cash",
      providerKey: null,
    },
    {
      methodKey: "bank_transfer",
      family: "bank_transfer",
      direction: "both",
      channels: ["web", "back_office", "portal"],
      labelEn: "Bank transfer",
      labelAr: "تحويل بنكي",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank"],
      legacyMethod: "bank",
      providerKey: null,
    },
    {
      methodKey: "card_terminal",
      family: "card",
      direction: "in",
      channels: ["pos", "web"],
      labelEn: "Card terminal",
      labelAr: "ماكينة بطاقات",
      referenceRequired: false,
      confirmationPolicy: "provider",
      eligibleAccountKinds: ["clearing", "bank"],
      legacyMethod: "bank",
      providerKey: null,
    },
    {
      methodKey: "cheque",
      family: "cheque",
      direction: "both",
      channels: ["back_office", "portal"],
      labelEn: "Cheque",
      labelAr: "شيك",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank", "clearing"],
      legacyMethod: "bank",
      providerKey: null,
    },
    {
      methodKey: "mobile_wallet",
      family: "mobile_wallet",
      direction: "both",
      channels: ["pos", "web", "portal"],
      labelEn: "Mobile wallet",
      labelAr: "محفظة إلكترونية",
      referenceRequired: false,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank"],
      legacyMethod: null,
      providerKey: null,
    },
    {
      methodKey: "voucher",
      family: "voucher",
      direction: "in",
      channels: ["pos", "web"],
      labelEn: "Voucher",
      labelAr: "قسيمة",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["clearing"],
      legacyMethod: null,
      providerKey: null,
    },
  ],
}

/** Egypt-first pack (SPEC 10.2). Suggestions only: an organisation enables what it accepts. */
export const EGYPT_PAYMENT_METHOD_PACK: PaymentMethodPack = {
  countryCode: "EG",
  methods: [
    {
      methodKey: "cash",
      family: "cash",
      direction: "both",
      channels: ALL_CHANNELS,
      labelEn: "Cash",
      labelAr: "نقدًا",
      referenceRequired: false,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["cash"],
      legacyMethod: "cash",
      providerKey: null,
    },
    {
      methodKey: "bank_transfer",
      family: "bank_transfer",
      direction: "both",
      channels: ["web", "back_office", "portal"],
      labelEn: "Bank transfer",
      labelAr: "تحويل بنكي",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank"],
      legacyMethod: "bank",
      providerKey: null,
    },
    {
      // InstaPay is an IPN transfer rail, not an account (SPEC 2.6): the destination
      // is the receiving bank account. Confirmation stays manual in this slice —
      // a manual record is not a live IPN integration.
      methodKey: "instapay",
      family: "bank_transfer",
      direction: "both",
      channels: ["web", "back_office", "portal"],
      labelEn: "InstaPay",
      labelAr: "إنستا باي",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank"],
      legacyMethod: "bank",
      providerKey: "instapay",
    },
    {
      // Funds due from the acquirer sit in clearing until settled (SPEC 10.2).
      methodKey: "card_terminal",
      family: "card",
      direction: "in",
      channels: ["pos", "web"],
      labelEn: "Card terminal",
      labelAr: "ماكينة بطاقات",
      referenceRequired: false,
      confirmationPolicy: "provider",
      eligibleAccountKinds: ["clearing", "bank"],
      legacyMethod: "bank",
      providerKey: null,
    },
    {
      // Fawry is a provider collection route (SPEC 2.6): proceeds may sit in a
      // provider clearing balance before the bank deposit, so no legacy equivalent.
      methodKey: "fawry_reference",
      family: "payment_provider",
      direction: "in",
      channels: ["pos", "web", "portal"],
      labelEn: "Fawry reference",
      labelAr: "مرجع فوري",
      referenceRequired: true,
      confirmationPolicy: "provider",
      eligibleAccountKinds: ["clearing", "bank"],
      legacyMethod: null,
      providerKey: "fawry",
    },
    {
      methodKey: "mobile_wallet",
      family: "mobile_wallet",
      direction: "both",
      channels: ["pos", "web", "portal"],
      labelEn: "Mobile wallet",
      labelAr: "محفظة إلكترونية",
      referenceRequired: false,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank"],
      legacyMethod: null,
      providerKey: null,
    },
    {
      methodKey: "cheque",
      family: "cheque",
      direction: "both",
      channels: ["back_office", "portal"],
      labelEn: "Cheque",
      labelAr: "شيك",
      referenceRequired: true,
      confirmationPolicy: "manual",
      eligibleAccountKinds: ["bank", "clearing"],
      legacyMethod: "bank",
      providerKey: null,
    },
  ],
}

export const PAYMENT_METHOD_PACKS: readonly PaymentMethodPack[] = [
  GENERIC_PAYMENT_METHOD_PACK,
  EGYPT_PAYMENT_METHOD_PACK,
]
