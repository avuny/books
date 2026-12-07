import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createPaymentMethodRepository } from "./payment-method.repository.js"
import { createPaymentMethodService } from "./payment-method.service.js"
import type { PaymentMethodRepository, PaymentMethodService } from "./payment-method.types.js"

let _repo: PaymentMethodRepository | undefined
let _service: PaymentMethodService | undefined

export function getPaymentMethodRepository(): PaymentMethodRepository {
  return (_repo ??= createPaymentMethodRepository({ db }))
}

export function getPaymentMethodService(): PaymentMethodService {
  return (_service ??= createPaymentMethodService({
    repository: getPaymentMethodRepository(),
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const paymentMethodService = new Proxy({} as PaymentMethodService, {
  get(_target, prop) {
    return (getPaymentMethodService() as any)[prop]
  },
})
