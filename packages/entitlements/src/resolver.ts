import {
  EntitlementErrorCode,
  LIMIT_UNLIMITED,
  type AccessState,
  type EntitlementSnapshot,
  type EntitlementValue,
  type FeatureState,
  type ModuleState,
} from "@avuny/contracts/entitlement"
import {
  PRODUCT_MODULES,
  PRODUCT_MODULE_KEYS,
  type ProductModuleKey,
} from "@avuny/contracts/modules"

/**
 * Entitlement resolver (saas-architecture SPEC section 4, rules R1 to R8, AC1).
 * A pure function: no database, no clock, no randomness. The caller loads the inputs, passes
 * `now`, and stores the result (S2-05). Same inputs always give the same snapshot.
 */

export interface ResolverEntitlement {
  key: string
  value: EntitlementValue
}

export interface ResolverAddon {
  /** Catalog key the add-on grants or increments. */
  key: string
  /** Per quantity, for `limit.*` keys. Modules and features ignore it. */
  increment: number
  quantity: number
}

export interface ResolverOverride {
  key: string
  value: EntitlementValue
  /** Null or missing = no expiry. Expired overrides are ignored. */
  expiresAt?: Date | null
}

export interface ResolverSwitch {
  moduleKey: ProductModuleKey
  enabled: boolean
}

export interface ResolverFeatureSwitch {
  key: string
  enabled: boolean
}

export interface ResolveInput {
  /** The organization's own feature switches. A missing row means on when entitled. */
  featureSwitches?: readonly ResolverFeatureSwitch[]
  /** Features that start off until the owner switches them on (FEATURES-SPEC 4.1 opt-in). */
  optInFeatures?: readonly string[]
  /** Feature states in the previous snapshot, to detect `frozen` (D5). */
  previousFeatureStates?: Readonly<Record<string, FeatureState>>
  orgId: string
  /** Version of the snapshot being produced (previous version + 1; the caller owns it, R5). */
  version: number
  now: Date
  /**
   * Entitlements of the plan the organization is on: its subscription plan, else Free, or
   * `legacy` for organizations that existed at rollout (R8, R20). Null = no entitlements at all,
   * which still resolves (core stays on).
   */
  planEntitlements: readonly ResolverEntitlement[] | null
  addons?: readonly ResolverAddon[]
  overrides?: readonly ResolverOverride[]
  switches?: readonly ResolverSwitch[]
  /**
   * All known `feature.*` and `limit.*` keys from the catalog. When given, any other feature or
   * limit key in the inputs is rejected (R6). Module keys are always checked against the registry.
   */
  knownKeys?: ReadonlySet<string>
  /** Access state from the subscription lifecycle (SPEC 3.2); defaults to `full`. */
  accessState?: AccessState
  /**
   * State of each module in the previous snapshot. A module that was `enabled` or `winding_down`
   * and is no longer enabled resolves to `winding_down` (Q6), unless listed in `windDownDone`.
   */
  previousStates?: Partial<Record<ProductModuleKey, ModuleState>>
  /** Modules whose wind-down is finished (open documents completed or cancelled). */
  windDownDone?: ReadonlySet<ProductModuleKey>
}

export class EntitlementKeyUnknownError extends Error {
  readonly code = EntitlementErrorCode.ENTITLEMENT_KEY_UNKNOWN
  constructor(
    readonly key: string,
    readonly source: string
  ) {
    super(`Unknown entitlement key "${key}" in ${source}`)
    this.name = "EntitlementKeyUnknownError"
  }
}

export class EntitlementValueInvalidError extends Error {
  constructor(
    readonly key: string,
    readonly source: string
  ) {
    super(`Invalid value for "${key}" in ${source}`)
    this.name = "EntitlementValueInvalidError"
  }
}

const isProductModuleKey = (k: string): k is ProductModuleKey =>
  (PRODUCT_MODULE_KEYS as readonly string[]).includes(k)

function checkKey(
  key: string,
  source: string,
  known?: ReadonlySet<string>
): void {
  if (key.startsWith("module.")) {
    if (!isProductModuleKey(key.slice(7)))
      throw new EntitlementKeyUnknownError(key, source)
    return
  }
  if (key.startsWith("feature.") || key.startsWith("limit.")) {
    if (known && !known.has(key))
      throw new EntitlementKeyUnknownError(key, source)
    return
  }
  throw new EntitlementKeyUnknownError(key, source)
}

function checkValue(
  key: string,
  value: EntitlementValue,
  source: string
): void {
  if (key.startsWith("module.") && typeof value !== "boolean") {
    throw new EntitlementValueInvalidError(key, source)
  }
  if (key.startsWith("limit.")) {
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < LIMIT_UNLIMITED
    ) {
      throw new EntitlementValueInvalidError(key, source)
    }
  }
}

/** Topological order of the hard dependency graph: dependencies come before dependents. */
const DEPENDENCY_ORDER: readonly ProductModuleKey[] = (() => {
  const done = new Set<ProductModuleKey>()
  const order: ProductModuleKey[] = []
  const visit = (k: ProductModuleKey, path: readonly ProductModuleKey[]) => {
    if (done.has(k)) return
    if (path.includes(k))
      throw new Error(`Module dependency cycle: ${[...path, k].join(" -> ")}`)
    for (const dep of PRODUCT_MODULES[k].dependsOn) visit(dep, [...path, k])
    done.add(k)
    order.push(k)
  }
  for (const k of PRODUCT_MODULE_KEYS) visit(k, [])
  return order
})()

/** R1: plan value, then add-ons, then the (unexpired) override last. */
export function resolveValues(
  input: ResolveInput
): Map<string, EntitlementValue> {
  const values = new Map<string, EntitlementValue>()

  for (const e of input.planEntitlements ?? []) {
    checkKey(e.key, "plan", input.knownKeys)
    checkValue(e.key, e.value, "plan")
    values.set(e.key, e.value)
  }

  for (const a of input.addons ?? []) {
    checkKey(a.key, "add-on", input.knownKeys)
    if (a.key.startsWith("limit.")) {
      const current = values.get(a.key)
      // Unlimited stays unlimited; a missing plan value counts as zero.
      if (current === LIMIT_UNLIMITED) continue
      const base = typeof current === "number" ? current : 0
      values.set(a.key, base + a.increment * a.quantity)
    } else if (a.quantity > 0) {
      // Modules and features: the add-on grants it. An enum feature keeps the plan's own value.
      const current = values.get(a.key)
      values.set(a.key, typeof current === "string" ? current : true)
    }
  }

  for (const o of input.overrides ?? []) {
    checkKey(o.key, "override", input.knownKeys)
    checkValue(o.key, o.value, "override")
    if (o.expiresAt && o.expiresAt.getTime() <= input.now.getTime()) continue
    values.set(o.key, o.value)
  }

  return values
}

export function resolveEntitlements(input: ResolveInput): EntitlementSnapshot {
  const values = resolveValues(input)
  const switches = new Map<ProductModuleKey, boolean>(
    (input.switches ?? []).map((s) => [s.moduleKey, s.enabled])
  )

  const modules = {} as EntitlementSnapshot["modules"]
  const stateOf = (k: ProductModuleKey): ModuleState => modules[k]!.state

  // #1973: while an organization is `restricted` it keeps the modules its screens need to show and
  // export its own data. Two rules carry that, and only that: a module that was live is
  // `winding_down` rather than `locked`, and a dependency in that state satisfies the chain for
  // another module that was live too - otherwise one module off upstream takes the screen the
  // customer's own data is on. Writes are still refused at the request path (#1087); this decides
  // only what may be read, and `windDownDone` still ends the wind-down.
  const restricted = (input.accessState ?? "full") === "restricted"
  const wasLiveBefore = (k: ProductModuleKey): boolean => {
    const prev = input.previousStates?.[k]
    return prev === "enabled" || prev === "winding_down"
  }
  const dependencyReadable = (k: ProductModuleKey, dep: ProductModuleKey) =>
    stateOf(dep) === "enabled" ||
    (restricted && wasLiveBefore(k) && stateOf(dep) === "winding_down")

  // R2: enabled only if entitled, switched on, and every dependency is enabled.
  for (const key of DEPENDENCY_ORDER) {
    const spec = PRODUCT_MODULES[key]
    const entitled = !spec.switchable
      ? true
      : values.get(`module.${key}`) === true
    // A missing switch row means the catalog default (SPEC 5); core cannot be switched off.
    const switchedOn = !spec.switchable
      ? true
      : (switches.get(key) ?? spec.defaultOn)

    let state: ModuleState
    if (!entitled || !switchedOn) {
      if (wasLiveBefore(key) && !input.windDownDone?.has(key))
        state = "winding_down"
      else state = !entitled ? "locked" : "off"
    } else if (spec.dependsOn.some((dep) => !dependencyReadable(key, dep))) {
      state = "blocked_by_dependency"
    } else {
      state = "enabled"
    }
    modules[key] = { state, entitled, switchedOn }
  }

  const features: EntitlementSnapshot["features"] = {}
  const limits: EntitlementSnapshot["limits"] = {}
  for (const [key, value] of values) {
    if (key.startsWith("feature.")) features[key] = value as boolean | string
    else if (key.startsWith("limit.")) limits[key] = value as number
  }

  const featureStates: Record<string, FeatureState> = {}
  const fSwitch = new Map(
    (input.featureSwitches ?? []).map((f) => [f.key, f.enabled])
  )
  const optIn = new Set(input.optInFeatures ?? [])
  for (const key of Object.keys(features)) {
    const v = features[key]
    const entitled = v !== false && v !== ""
    const on = fSwitch.get(key) ?? !optIn.has(key)
    if (entitled && on) featureStates[key] = "enabled"
    else if (entitled) featureStates[key] = "off"
    else {
      const prev = input.previousFeatureStates?.[key]
      featureStates[key] =
        prev === "enabled" || prev === "frozen" ? "frozen" : "locked"
    }
  }

  return {
    orgId: input.orgId,
    version: input.version,
    featureStates,
    accessState: input.accessState ?? "full",
    modules,
    features,
    limits,
    computedAt: input.now.toISOString(),
  }
}
