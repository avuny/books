import type {
  ActivityLogAction,
  PaymentMethodErrorCode,
  PermissionKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { createPaymentMethodRepository } from "./payment-method.repository.js"
import type { createPaymentMethodService } from "./payment-method.service.js"

export type PaymentMethodRepository = ReturnType<typeof createPaymentMethodRepository>
export type PaymentMethodService = ReturnType<typeof createPaymentMethodService>

export type Code = PaymentMethodErrorCode | RoleErrorCode

export interface PaymentMethodServiceDeps {
  repository: PaymentMethodRepository
  permissions: {
    check(
      actor: { userId: string },
      action: PermissionKey,
      scope: { resourceId: string; orgId: string },
    ): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}
