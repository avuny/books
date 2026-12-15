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
  return { ...org, ownerUsername: input.ownerUsername }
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
    // The row marks the module as installed for the org; the override
    // value above drives its state (enabled/disabled), so this stays
    // `enabled: true` even when the override disables the module —
    // the employee int tests rely on the same shape for hr_core.
    .values({ orgId, moduleKey: key, enabled: true })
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

/**
 * Enables the `hr_core` product module for one organization in the test
 * DB. Fresh orgs have it locked (no system plan includes it), so
 * employee writes return 403 HR_EMPLOYEE_MODULE_DISABLED until it is
 * enabled. Shared helper (HR 03, #466): the employee and org-structure
 * int tests used inline copies of this before it lived here.
 */
export async function enableHrCore(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_core",
    true,
    "integration test: enable hr_core for HR tests"
  )
}

/** Disables the `hr_core` product module for one organization. */
export async function disableHrCore(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_core",
    false,
    "integration test: disable hr_core for HR tests"
  )
}

/**
 * Enables the `hr_attendance` product module for one organization in
 * the test DB (HR 03, #466). Fresh orgs have it locked, so attendance
 * writes return 403 HR_*_MODULE_DISABLED until it is enabled.
 */
export async function enableHrAttendance(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_attendance",
    true,
    "integration test: enable hr_attendance for attendance tests"
  )
}

/** Disables the `hr_attendance` product module for one organization. */
export async function disableHrAttendance(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_attendance",
    false,
    "integration test: disable hr_attendance for attendance tests"
  )
}

/**
 * Enables the `hr_leave` product module for one organization in the
 * test DB (HR 04, #467). Fresh orgs have it locked, so leave writes
 * return 403 HR_*_MODULE_DISABLED until it is enabled.
 */
export async function enableHrLeave(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_leave",
    true,
    "integration test: enable hr_leave for leave tests"
  )
}

/** Disables the `hr_leave` product module for one organization. */
export async function disableHrLeave(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_leave",
    false,
    "integration test: disable hr_leave for leave tests"
  )
}

/**
 * Enables the `hr_expenses` product module for one organization in
 * the test DB (HR 07, #470). Fresh orgs have it locked, so expense
 * writes return 403 HR_*_MODULE_DISABLED until it is enabled.
 */
export async function enableHrExpenses(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_expenses",
    true,
    "integration test: enable hr_expenses for expenses tests"
  )
}

/** Disables the `hr_expenses` product module for one organization. */
export async function disableHrExpenses(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_expenses",
    false,
    "integration test: disable hr_expenses for expenses tests"
  )
}

/**
 * Enables the `hr_self_service` product module for one organization in
 * the test DB (HR 12, #471). Fresh orgs have it locked, so self-service
 * writes return 403 HR_SELF_MODULE_DISABLED until it is enabled.
 */
export async function enableHrSelfService(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_self_service",
    true,
    "integration test: enable hr_self_service for self-service tests"
  )
}

/** Disables the `hr_self_service` product module for one organization. */
export async function disableHrSelfService(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_self_service",
    false,
    "integration test: disable hr_self_service for self-service tests"
  )
}

/**
 * Enables the `hr_recruitment` product module for one organization in
 * the test DB (HR 08, #472). Fresh orgs have it locked, so recruitment
 * writes return 403 HR_RECRUITMENT_MODULE_DISABLED until it is enabled.
 */
export async function enableHrRecruitment(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_recruitment",
    true,
    "integration test: enable hr_recruitment for recruitment tests"
  )
}

/** Disables the `hr_recruitment` product module for one organization. */
export async function disableHrRecruitment(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_recruitment",
    false,
    "integration test: disable hr_recruitment for recruitment tests"
  )
}

/**
 * Enables the `hr_onboarding` product module for one organization in
 * the test DB (HR 09, #473). Fresh orgs have it locked, so onboarding
 * writes return 403 HR_ONBOARDING_MODULE_DISABLED until it is enabled.
 */
export async function enableHrOnboarding(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_onboarding",
    true,
    "integration test: enable hr_onboarding for onboarding tests"
  )
}

/** Disables the `hr_onboarding` product module for one organization. */
export async function disableHrOnboarding(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_onboarding",
    false,
    "integration test: disable hr_onboarding for onboarding tests"
  )
}

/**
 * Enables the `hr_performance` product module for one organization in
 * the test DB (HR 10, #474). Fresh orgs have it locked, so performance
 * writes return 403 HR_PERFORMANCE_MODULE_DISABLED until it is enabled.
 */
export async function enableHrPerformance(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_performance",
    true,
    "integration test: enable hr_performance for performance tests"
  )
}

/** Disables the `hr_performance` product module for one organization. */
export async function disableHrPerformance(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_performance",
    false,
    "integration test: disable hr_performance for performance tests"
  )
}

/**
 * Enables the `hr_training` product module for one organization in
 * the test DB (HR 11, #475). Fresh orgs have it locked, so training
 * writes return 403 HR_TRAINING_MODULE_DISABLED until it is enabled.
 */
export async function enableHrTraining(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_training",
    true,
    "integration test: enable hr_training for training tests"
  )
}

/** Disables the `hr_training` product module for one organization. */
export async function disableHrTraining(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_training",
    false,
    "integration test: disable hr_training for training tests"
  )
}

/**
 * Enables the `hr_reports` product module for one organization in
 * the test DB (HR 14, #476). Fresh orgs have it locked, so report
 * reads return 403 HR_REPORT_MODULE_DISABLED until it is enabled.
 * Depends on hr_core; enable that first (enableHrCore).
 */
export async function enableHrReports(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_reports",
    true,
    "integration test: enable hr_reports for reports tests"
  )
}

/** Disables the `hr_reports` product module for one organization. */
export async function disableHrReports(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.hr_reports",
    false,
    "integration test: disable hr_reports for reports tests"
  )
}

/**
 * Enables the `accounting` product module for one organization in the
 * test DB. Fresh orgs have it locked; expense approvals, reimbursements,
 * advance gives/settles/recovers and loan disbursements check the
 * accounting state before posting and surface
 * JOURNAL_NOT_POSTED_MODULE_OFF while it is off.
 */
export async function enableAccounting(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.accounting",
    true,
    "integration test: enable accounting for expenses tests"
  )
}

/** Disables the `accounting` product module for one organization. */
export async function disableAccounting(orgId: string): Promise<void> {
  await setModuleOverride(
    orgId,
    "module.accounting",
    false,
    "integration test: disable accounting for expenses tests"
  )
}

/**
 * Enables accounting for one organization AND seeds its chart of
 * accounts, so expense postings can land journals. Since #1552 an
 * organization is created with its chart, so the seed is normally a
 * no-op here; it stays because `initializeChartOfAccounts` is idempotent
 * and skips accounts that already exist, and because the orgs this is
 * called on in older suites predate that.
 */
export async function enableAccountingForPosting(
  orgId: string,
): Promise<void> {
  await enableAccounting(orgId)
  const { getAccountingService } = await import(
    "../modules/accounting/deps.js"
  )
  await db.transaction(async (tx) => {
    await getAccountingService().initializeChartOfAccounts(orgId, tx)
  })
}
