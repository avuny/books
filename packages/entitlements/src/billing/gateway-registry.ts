import { paymobGatewayFactory } from "./paymob-gateway.js"
import { fakeGatewayFactory } from "./fake-gateway.js"
import type { GatewayFactories } from "./gateway-factory.js"

/**
 * Every gateway adapter the code ships. Both Workers use this map: the platform Worker for webhooks,
 * the Books Worker to open a checkout. A row in the admin app's Payment gateways screen switches one
 * on; a gateway with no entry here cannot be used. Fawry and Stripe are added here as they land.
 */
export const gatewayFactories: GatewayFactories = {
  fake: fakeGatewayFactory,
  paymob: paymobGatewayFactory,
}
