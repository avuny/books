import { assertProductionSecrets, config } from "./apps/server/src/api/config.ts"

const pepper = process.env.POS_PIN_PEPPER ?? ""
console.log("NODE_ENV =", process.env.NODE_ENV)
console.log("POS_PIN_PEPPER length =", pepper.length)

try {
  assertProductionSecrets(process.env)
  console.log("assertProductionSecrets: PASSED (no throw) with a", pepper.length, "char pepper")
} catch (e) {
  console.log("assertProductionSecrets: THREW ->", (e as Error).message)
}

try {
  const v = config.CORS_ORIGINS
  console.log("config.CORS_ORIGINS read OK:", v)
} catch (e) {
  const msg = (e as Error).message
  console.log("config.CORS_ORIGINS THREW. first 30 chars:", JSON.stringify(msg.slice(0, 30)))
  console.log("--- full message ---")
  console.log(msg)
}
