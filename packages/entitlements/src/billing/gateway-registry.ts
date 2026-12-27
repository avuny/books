import { paymobGatewayFactory } from "./paymob-gateway.js"
import { stripeGatewayFactory } from "./stripe-gateway.js"
import { fakeGatewayFactory } from "./fake-gateway.js"
import type { GatewayFactories } from "./gateway-factory.js"

/**
 * Every gateway adapter the code ships. Both Workers use this map: the platform Worker for webhooks,
 * the Books Worker to open a checkout. A row in the admin app's Payment gateways screen switches one
 * on; a gateway with no entry here cannot be used. Fawry is added when the owner has an onboarding pack.
 *
 * The `fake` gateway is registered in tests only (`NODE_ENV=test`, which the integration
 * suite sets before importing the app): a production Worker never has it in this map, so
 * no admin row or secret can switch a pretend gateway on where real money moves.
 */
export const buildGatewayFactories = (
  env: Record<string, string | undefined>
): GatewayFactories => ({
  ...(env.NODE_ENV === "test" ? { fake: fakeGatewayFactory } : {}),
  paymob: paymobGatewayFactory,
  stripe: stripeGatewayFactory,
})

const runtimeEnv: Record<string, string | undefined> =
  typeof process !== "undefined" && process.env ? process.env : {}

export const gatewayFactories: GatewayFactories =
  buildGatewayFactories(runtimeEnv)
