import { randomBytes } from "node:crypto"
import { eq } from "drizzle-orm"
import type {
  AuthResponse,
  CreateOrganizationInput,
  OrganizationDto,
} from "@avuny/contracts"
import {
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationModules,
} from "@avuny/db"
import { getCaptureOutbox } from "../modules/messaging/index.js"
import { db } from "../db.js"
import { ApiClient, expectOk, type RequestableApp } from "./api-client.js"

/** Short, collision-free suffix for identifiers, org codes and usernames. */
export const uniqueId = (): string =>
  `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`

export interface TestUser {
  id: string
  name: string
  identifier: string
  password: string
  /** Authenticated caller for this user. */
  api: ApiClient
}

export interface TestOrganization extends OrganizationDto {
  /** The owner's sign-in handle inside this organization. */
  ownerUsername: string
}

const DEFAULT_PASSWORD = "Passw0rd!-integration"

/**
 * Registers a user through the REAL public flow:
 * send-otp -> (OTP read from the capture outbox) -> verify -> sign-up.
 */
export async function createUser(
  app: RequestableApp,
  overrides: Partial<Pick<TestUser, "name" | "identifier" | "password">> = {}
): Promise<TestUser> {
  const id = uniqueId()
  const identifier = (
    overrides.identifier ?? `it-${id}@example.com`
  ).toLowerCase()
  const password = overrides.password ?? DEFAULT_PASSWORD
  const name = overrides.name ?? `Test User ${id}`
  const caller = ApiClient.create(app)

  const challenge = expectOk(
    await caller.post<{ challengeId: string }>("/auth/sign-up/send-otp", {
      json: { identifier },
    }),
    202
  )
  const verified = expectOk(
    await caller.post<{ verificationToken: string }>("/otp/verify", {
      json: {
        challengeId: challenge.challengeId,
        code: getCaptureOutbox().lastOtp(identifier),
      },
    })
  )
  const auth = expectOk(
    await caller.post<AuthResponse>("/auth/sign-up", {
      json: {
        identifier,
        name,
        password,
        verificationToken: verified.verificationToken,
      },
    })
  )

  return {
    id: auth.user.id,
    name,
    identifier,
    password,
    api: caller.withToken(auth.tokens.accessToken),
  }
}

/** Signs an existing user in again (new session, new token). */
export async function signIn(
  app: RequestableApp,
  user: TestUser
): Promise<TestUser> {
  const caller = ApiClient.create(app)
  const auth = expectOk(
    await caller.post<AuthResponse>("/auth/sign-in", {
      json: { identifier: user.identifier, password: user.password },
    })
  )
  return { ...user, api: caller.withToken(auth.tokens.accessToken) }
}

/** Creates an organization owned by `owner` through the real endpoint. */
export async function createOrganization(
  owner: TestUser,
  overrides: Partial<CreateOrganizationInput> = {}
): Promise<TestOrganization> {
  const id = uniqueId()
  const input: CreateOrganizationInput = {
    code: `t-${id}`,
    name: `Test Org ${id}`,
    defaultCurrency: "USD",
    timezone: "UTC",
    ownerUsername: `owner-${id}`,
    ...overrides,
  }
  const org = expectOk(
    await owner.api.post<OrganizationDto>("/organizations", { json: input }),
    201
  )
  await enableGatedModules(org.id)
  return { ...org, ownerUsername: input.ownerUsername }
}

/** Product modules that the API module gate guards. CRM is left to its own tests. */
const GATED_MODULES = [
  "inventory",
  "inventory_advanced",
  "purchasing",
  "sales",
  "accounting",
] as const

/**
 * A fresh organization is on the default plan, which does not include every module. Route tests
 * exercise many modules, so the API module gate would refuse them. This grants the guarded modules
 * through admin overrides, the same data an admin grant uses, and drops the stored snapshot so the
 * next read recomputes with them. Tests of the gate itself turn a module off with
 * `setModuleOverride`, which replaces the override for the same key.
 */
export async function enableGatedModules(orgId: string): Promise<void> {
  for (const key of GATED_MODULES) {
    await db
      .insert(organizationEntitlementOverrides)
      .values({
        orgId,
        key: `module.${key}`,
        kind: "module",
        value: true,
        reason: "integration test: default modules for route tests",
      })
      .onConflictDoNothing()
  }
  await db
    .delete(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
}

/** The most common arrange step: a signed-in user who owns a fresh organization. */
export async function createUserWithOrganization(app: RequestableApp) {
  const owner = await createUser(app)
  const org = await createOrganization(owner)
  return { owner, org }
}

/**
 * Sets a `module.*` entitlement override for one organization in the test
 * DB, then deletes the stored entitlement snapshot so the next read
 * recomputes with the override (`getEntitlementSnapshot` recomputes when
 * no snapshot row exists). No endpoint can produce this state, so the
 * grant is inserted directly. Upserts: an earlier override for the same
 * (org, key) is replaced, so enable → disable → re-enable round-trips
 * work in one test.
 */
export async function setModuleOverride(
  orgId: string,
  key: `module.${string}`,
  value: boolean,
  reason: string
): Promise<void> {
  await db
    .insert(organizationEntitlementOverrides)
    .values({
      orgId,
      key,
      kind: "module",
      value,
      reason,
    })
    .onConflictDoUpdate({
      target: [
        organizationEntitlementOverrides.orgId,
        organizationEntitlementOverrides.key,
      ],
      set: { value },
    })
  await db
    .insert(organizationModules)
    .values({ orgId, moduleKey: "module.crm", enabled: true })
    .onConflictDoUpdate({
      target: [organizationModules.orgId, organizationModules.moduleKey],
      set: { enabled: true },
    })
  await db
    .delete(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))
}

/**
 * Enables the `crm` product module for one organization in the test DB.
 * Fresh orgs have `crm` locked (no system plan includes it, and the module
 * defaults off), so Lead writes return 403 CRM_MODULE_DISABLED until it is
 * enabled.
 */
export async function enableCrm(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.crm",
    true,
    "integration test: enable crm for lead tests"
  )
}

/** Disables the `crm` product module for one organization (LP4-02). */
export async function disableCrm(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.crm",
    false,
    "integration test: disable crm for lead tests"
  )
}

/**
 * Disables the `sales` product module for one organization (LP4-02,
 * LEAD-AC7). Fresh orgs have Sales enabled by their plan; the override
 * turns it off so the full Lead flow can be proven without Sales.
 */
export async function disableSales(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.sales",
    false,
    "integration test: disable sales for lead tests"
  )
}
