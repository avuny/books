import { fakeGatewayFactory } from "./fake-gateway.js"
import type { GatewayFactories } from "./gateway-factory.js"

/**
 * Every gateway adapter the code ships. Both Workers use this map: the platform Worker for webhooks,
 * the Books Worker to open a checkout. A row in the admin app's Payment gateways screen switches one
 * on; a gateway with no entry here cannot be used. Real adapters (Paymob, Fawry, Stripe) are added here.
 */
export const gatewayFactories: GatewayFactories = {
  fake: fakeGatewayFactory,
}
