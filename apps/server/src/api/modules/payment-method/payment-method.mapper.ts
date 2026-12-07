import type { OrganizationPaymentMethod } from "@avuny/db"
import type {
  PaymentMethodChannel,
  PaymentMethodConfirmationPolicy,
  PaymentMethodDirection,
  PaymentMethodDto,
  PaymentMethodFamily,
  PaymentMethodLegacyMethod,
} from "@avuny/contracts"

export function toPaymentMethodDto(row: OrganizationPaymentMethod): PaymentMethodDto {
  return {
    id: row.id,
    orgId: row.orgId,
    methodKey: row.methodKey,
    countryCode: row.countryCode,
    family: row.family as PaymentMethodFamily,
    direction: row.direction as PaymentMethodDirection,
    channels: row.channels as PaymentMethodChannel[],
    labelEn: row.labelEn,
    labelAr: row.labelAr,
    referenceRequired: row.referenceRequired,
    confirmationPolicy: row.confirmationPolicy as PaymentMethodConfirmationPolicy,
    eligibleAccountKinds: row.eligibleAccountKinds as PaymentMethodDto["eligibleAccountKinds"],
    legacyMethod: row.legacyMethod as PaymentMethodLegacyMethod | null,
    providerKey: row.providerKey,
    enabled: row.enabled,
    isCustom: row.isCustom,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
