import { randomBytes } from "node:crypto"
import type { APIRequestContext } from "@playwright/test"
import { API_URL } from "./env.ts"
import { waitForOtp } from "./outbox.ts"

export const uniqueId = () =>
  `${Date.now().toString(36)}${randomBytes(3).toString("hex")}`

export const TEST_PASSWORD = "Passw0rd!-e2e-test"

export interface Account {
  id: string
  name: string
  identifier: string
  password: string
  accessToken: string
}

interface Envelope<T> {
  success: boolean
  data: T
}

async function post<T>(
  request: APIRequestContext,
  path: string,
  data: unknown,
  token?: string
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    data,
    headers: token ? { authorization: `Bearer ${token}` } : undefined,
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

/**
 * Arrange helper: registers a user through the real public API (send-otp -> verify -> sign-up).
 * Pass `context.request` so the refresh cookie lands in the browser context too.
 * The UI sign-up flow itself is covered by specs/auth.e2e.ts; everything else starts from here.
 */
export async function registerAccount(
  request: APIRequestContext,
  /** When given, registers exactly this identifier (used for an invitee). */
  identifier?: string
): Promise<Account> {
  const id = uniqueId()
  const identifierValue = identifier ?? `e2e-${id}@example.com`
  const name = `E2E User ${id}`

  const challenge = await post<{ challengeId: string }>(
    request,
    "/auth/sign-up/send-otp",
    {
      identifier: identifierValue,
    }
  )
  const verified = await post<{ verificationToken: string }>(
    request,
    "/otp/verify",
    {
      challengeId: challenge.challengeId,
      code: await waitForOtp(identifierValue),
    }
  )
  const auth = await post<{
    user: { id: string }
    tokens: { accessToken: string }
  }>(request, "/auth/sign-up", {
    identifier: identifierValue,
    name,
    password: TEST_PASSWORD,
    verificationToken: verified.verificationToken,
  })
  return {
    id: auth.user.id,
    name,
    identifier: identifierValue,
    password: TEST_PASSWORD,
    accessToken: auth.tokens.accessToken,
  }
}

export async function listOrganizations(
  request: APIRequestContext,
  account: Account
): Promise<{ id: string; code: string; name: string }[]> {
  const res = await request.get(`${API_URL}/api/organizations`, {
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as Envelope<{
    items: { id: string; code: string; name: string }[]
  }>
  return body.data.items
}

async function get<T>(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<T> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `GET ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

export interface Organization {
  id: string
  code: string
  name: string
}

export interface CreateOrganizationOptions {
  /**
   * Switch sales and purchasing on once the organization exists. On by default: the specs that open
   * their screens arrange their data through the API and never switch the module on themselves, and
   * the locked-module guard (#1080) refuses a screen whose module is off. The browser run has
   * `API_MODULE_GATE` off, so those writes were accepted while the screen was refused.
   *
   * A spec that asserts what a fresh organization does *not* have passes `false`: the dashboard
   * without money widgets, or a module that is off rather than winding down. Switching an enabled
   * module off lands it in `winding_down`, where reads stay open by design, so a spec that needs the
   * `off` state has to start from an organization that never had the module on.
   */
  switchOnModules?: boolean
  /**
   * The organization's display name. Defaults to the generated `E2E Org <id>`, which is fine for a
   * spec that only needs an organization - but a screenshot of a control that shows the name needs a
   * name shaped like a customer's, or the capture proves nothing about how a real one fits (#1804).
   */
  name?: string
}

/**
 * Arrange helper: creates an organization through the real API.
 *
 * This is a suite arrangement, not a product default: a spec that needs a module off says so itself
 * with `switchModuleOff`, or creates the organization with `switchOnModules: false`.
 */
export async function createOrganization(
  request: APIRequestContext,
  account: Account,
  options: CreateOrganizationOptions = {}
): Promise<Organization> {
  const id = uniqueId()
  const org = await post<Organization>(
    request,
    "/organizations",
    {
      code: `e2e-${id}`,
      name: options.name ?? `E2E Org ${id}`,
      defaultCurrency: "USD",
      timezone: "UTC",
      ownerUsername: `owner-${id}`,
    },
    account.accessToken
  )
  // Through the real API, and through the helper that throws on a refusal, so a failed switch fails
  // the test instead of leaving the organization half arranged.
  if (options.switchOnModules ?? true) {
    for (const key of ["sales", "purchasing"] as const) {
      await setModule(request, account, org.id, key, true)
    }
  }
  return org
}

export interface OrganizationModule {
  key: string
  state: string
  entitled: boolean
  switchedOn: boolean
  dependsOn: string[]
}

/** The module states an organization resolves, as the web client reads them. */
export async function listOrganizationModules(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<OrganizationModule[]> {
  const data = await get<{ modules: OrganizationModule[] }>(
    request,
    `/organizationModule/organizations/${orgId}/modules`,
    account.accessToken
  )
  return data.modules
}

/**
 * Switches a module off, and every module that depends on it first.
 *
 * The organizations this suite creates are entitled to every module (the e2e default plan in
 * apps/server/src/api/test-support/database.ts), so a spec that asserts the module-off answer
 * states it here instead of inheriting it from a plan that lacks the module. Dependents go first
 * because the API refuses to switch off a module that another enabled module depends on.
 */
export async function switchModuleOff(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  key: string
): Promise<void> {
  const modules = await listOrganizationModules(request, account, orgId)
  const enabledDependents = (moduleKey: string): string[] =>
    modules
      .filter(
        (module) =>
          module.dependsOn.includes(moduleKey) && module.state === "enabled"
      )
      .flatMap((module) => [...enabledDependents(module.key), module.key])
  for (const moduleKey of [...new Set(enabledDependents(key))]) {
    await setModule(request, account, orgId, moduleKey, false)
  }
  await setModule(request, account, orgId, key, false)
}

/** Switches one module on or off through the real API, for the specs that arrange module state. */
export async function setModule(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  key: string,
  enabled: boolean
): Promise<void> {
  const res = await request.put(
    `${API_URL}/api/organizationModule/organizations/${orgId}/modules/${key}`,
    {
      data: { enabled },
      headers: { authorization: `Bearer ${account.accessToken}` },
    }
  )
  const body = (await res.json()) as Envelope<unknown>
  if (!res.ok() || !body.success) {
    throw new Error(
      `PUT modules/${key} ${enabled ? "on" : "off"} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
}

export interface LeadListItem {
  id: string
  orgId: string
  ownerId: string
  companyName: string | null
  contactName: string
  email: string | null
  phone: string | null
  source: string | null
  status: string
  convertedPartyId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export async function listLeads(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: LeadListItem[]; total: number }> {
  return get<{ items: LeadListItem[]; total: number }>(
    request,
    `/lead/organizations/${orgId}/crm/leads`,
    account.accessToken
  )
}

/** Arrange helper: creates a lead through the real API (needs CRM entitled). */
export async function createLead(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    ownerId: string
    contactName: string
    companyName?: string | null
    email?: string | null
    phone?: string | null
    source?: string | null
    campaignId?: string | null
  }
): Promise<LeadListItem> {
  return post<LeadListItem>(
    request,
    `/lead/organizations/${orgId}/crm/leads`,
    data,
    account.accessToken
  )
}

export type CampaignListItem = {
  id: string
  orgId: string
  name: string
  channel: string
  status: string
  startDate: string | null
  endDate: string | null
  costMinor: string | null
  currencyCode: string | null
  ownerId: string
  recipientCount: number
  attributedLeadCount: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export async function listCampaigns(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: CampaignListItem[]; total: number }> {
  return get<{ items: CampaignListItem[]; total: number }>(
    request,
    `/campaign/organizations/${orgId}/crm/campaigns`,
    account.accessToken
  )
}

/** Arrange helper: creates a campaign through the real API (needs CRM entitled). */
export async function createCampaign(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    ownerId: string
    name: string
    channel: string
    startDate?: string | null
    endDate?: string | null
    costMinor?: string | null
    currencyCode?: string | null
  }
): Promise<CampaignListItem> {
  return post<CampaignListItem>(
    request,
    `/campaign/organizations/${orgId}/crm/campaigns`,
    data,
    account.accessToken
  )
}

/** Arrange helper: activates a campaign through the real API. */
export async function activateCampaign(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  campaignId: string
): Promise<CampaignListItem> {
  return postNoBody<CampaignListItem>(
    request,
    `/campaign/organizations/${orgId}/crm/campaigns/${campaignId}/activate`,
    account.accessToken
  )
}

/** Arrange helper: completes a campaign through the real API. */
export async function completeCampaign(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  campaignId: string
): Promise<CampaignListItem> {
  return postNoBody<CampaignListItem>(
    request,
    `/campaign/organizations/${orgId}/crm/campaigns/${campaignId}/complete`,
    account.accessToken
  )
}

/** Arrange helper: enrols a lead or a converted customer as a recipient. */
export async function addCampaignRecipient(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  campaignId: string,
  data: { leadId?: string; partyId?: string }
): Promise<CampaignListItem> {
  return post<CampaignListItem>(
    request,
    `/campaign/organizations/${orgId}/crm/campaigns/${campaignId}/recipients`,
    data,
    account.accessToken
  )
}

export type ActivityListItem = {
  id: string
  orgId: string
  leadId: string | null
  opportunityId: string | null
  type: string
  status: string
  title: string
  dueAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  outcome: string | null
  assigneeId: string
  followUpActivityId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export async function listActivities(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  params?: { leadId?: string; opportunityId?: string; type?: string }
): Promise<{ items: ActivityListItem[]; total: number }> {
  const query = new URLSearchParams()
  if (params?.leadId) query.set("leadId", params.leadId)
  if (params?.opportunityId) query.set("opportunityId", params.opportunityId)
  if (params?.type) query.set("type", params.type)
  const suffix = query.size ? `?${query}` : ""
  return get<{ items: ActivityListItem[]; total: number }>(
    request,
    `/activity/organizations/${orgId}/crm/activities${suffix}`,
    account.accessToken
  )
}

/** Arrange helper: creates an activity through the real API (needs CRM entitled). */
export async function createActivity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    leadId?: string | null
    opportunityId?: string | null
    type: string
    title: string
    body?: string | null
    dueAt?: string | null
    assigneeId?: string | null
  }
): Promise<ActivityListItem> {
  return post<ActivityListItem>(
    request,
    `/activity/organizations/${orgId}/crm/activities`,
    data,
    account.accessToken
  )
}

/** Arrange helper: completes a TASK through the real API (needs CRM entitled). */
export async function completeActivity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  activityId: string,
  data?: { outcome?: string | null }
): Promise<ActivityListItem> {
  return post<ActivityListItem>(
    request,
    `/activity/organizations/${orgId}/crm/activities/${activityId}/complete`,
    data ?? {},
    account.accessToken
  )
}

async function postNoBody<T>(
  request: APIRequestContext,
  path: string,
  token: string
): Promise<T> {
  const res = await request.post(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

/** Arrange helper: qualifies a lead through the real API. */
export async function qualifyLead(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leadId: string
): Promise<LeadListItem> {
  return postNoBody<LeadListItem>(
    request,
    `/lead/organizations/${orgId}/crm/leads/${leadId}/qualify`,
    account.accessToken
  )
}

/** Arrange helper: converts a lead through the real API. */
export async function convertLead(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  leadId: string
): Promise<LeadListItem> {
  return postNoBody<LeadListItem>(
    request,
    `/lead/organizations/${orgId}/crm/leads/${leadId}/convert`,
    account.accessToken
  )
}

export interface Role {
  id: string
  name: string
  isSystem: boolean
}

/** Returns the id of the system Viewer role in this organization. */
export async function getViewerRoleId(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<string> {
  const data = await get<{ items: Role[] }>(
    request,
    `/roles/organizations/${orgId}/roles`,
    account.accessToken
  )
  const viewer = data.items.find((role) => role.name === "Viewer")
  if (!viewer) throw new Error(`No Viewer role in organization ${orgId}`)
  return viewer.id
}

export interface Invitation {
  id: string
  orgId: string
  identifier: string
  roleId: string
  status: string
}

/** Arrange helper: invites a user to the organization through the real API. */
export async function inviteMember(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  identifier: string,
  roleId: string
): Promise<Invitation> {
  return post<Invitation>(
    request,
    `/organization-invitations/organizations/${orgId}/invitations`,
    { identifier, roleId },
    account.accessToken
  )
}

/** Arrange helper: the invitee accepts their invitation through the real API. */
export async function acceptInvitation(
  request: APIRequestContext,
  account: Account,
  invitationId: string
): Promise<{ orgId: string }> {
  return postNoBody<{ orgId: string }>(
    request,
    `/organization-invitations/me/invitations/${invitationId}/accept`,
    account.accessToken
  )
}

export interface OpportunityListItem {
  id: string
  orgId: string
  leadId: string
  partyId: string | null
  ownerId: string
  title: string
  amountMinor: string
  currencyCode: string
  stage: string
  expectedCloseDate: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export async function listOpportunities(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: OpportunityListItem[]; total: number }> {
  return get<{ items: OpportunityListItem[]; total: number }>(
    request,
    `/opportunity/organizations/${orgId}/crm/opportunities`,
    account.accessToken
  )
}

/** Arrange helper: creates a deal through the real API (needs CRM entitled). */
export async function createOpportunity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    leadId: string
    ownerId: string
    title: string
    amountMinor?: string
    currencyCode?: string
    expectedCloseDate?: string | null
  }
): Promise<OpportunityListItem> {
  return post<OpportunityListItem>(
    request,
    `/opportunity/organizations/${orgId}/crm/opportunities`,
    data,
    account.accessToken
  )
}

/** Arrange helper: advances a deal through the real API. */
export async function advanceOpportunity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opportunityId: string,
  stage: string
): Promise<OpportunityListItem> {
  return post<OpportunityListItem>(
    request,
    `/opportunity/organizations/${orgId}/crm/opportunities/${opportunityId}/advance`,
    { stage },
    account.accessToken
  )
}

/** Arrange helper: wins a deal through the real API. */
export async function winOpportunity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opportunityId: string
): Promise<OpportunityListItem> {
  return postNoBody<OpportunityListItem>(
    request,
    `/opportunity/organizations/${orgId}/crm/opportunities/${opportunityId}/win`,
    account.accessToken
  )
}

/** Arrange helper: loses a deal through the real API. */
export async function loseOpportunity(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  opportunityId: string,
  reason: string
): Promise<OpportunityListItem> {
  return post<OpportunityListItem>(
    request,
    `/opportunity/organizations/${orgId}/crm/opportunities/${opportunityId}/lose`,
    { reason },
    account.accessToken
  )
}

export interface SalesOrderListItem {
  id: string
  total: number
}

export async function listSalesOrders(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: SalesOrderListItem[]; total: number }> {
  return get<{ items: SalesOrderListItem[]; total: number }>(
    request,
    `/salesOrder/organizations/${orgId}/sales-orders`,
    account.accessToken
  )
}

export interface TaxCodeItem {
  id: string
  code: string
  status: string
}

/** Arrange helper: creates and activates a TEST tax code with one TEST rate (no statutory figures). */
export async function createActiveTestTaxCode(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  code: string,
  rateBps: number,
  behavior: "ADDED" | "WITHHELD" = "ADDED",
  direction: "SALES" | "PURCHASES" = "SALES"
): Promise<TaxCodeItem> {
  const created = await post<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes`,
    {
      code,
      nameEn: `TEST ${code}`,
      nameAr: `اختبار ${code}`,
      kind: "OTHER",
      direction,
      behavior,
      ...(behavior === "WITHHELD" ? { withholdingBase: "NET" } : {}),
    },
    account.accessToken
  )
  await post<unknown>(
    request,
    `/tax/organizations/${orgId}/tax/rates`,
    { taxCodeId: created.id, rateBps, effectiveFrom: "2026-01-01" },
    account.accessToken
  )
  await postNoBody<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes/${created.id}/activate`,
    account.accessToken
  )
  return created
}

/**
 * Arrange helper: the code #1743 is about - a statutory kind, a rate, a recorded sign-off and
 * ACTIVE. `createActiveTestTaxCode` above cannot stand in for it: it uses the OTHER kind, which
 * activation accepts with no sign-off, so there is nothing for a rate to revoke and the panel has
 * no warning to show. TEST fixtures only, as everywhere in this harness: the rate is 1000 bps and
 * the code is named TEST-*.
 */
export async function createSignedOffActiveTestTaxCode(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  code: string,
  rateBps: number
): Promise<TaxCodeItem> {
  const created = await post<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes`,
    {
      code,
      nameEn: `TEST ${code}`,
      nameAr: `اختبار ${code}`,
      kind: "VAT",
      direction: "SALES",
      behavior: "ADDED",
    },
    account.accessToken
  )
  // The rate goes in before the sign-off, because the sign-off reviews the rate set.
  await post<unknown>(
    request,
    `/tax/organizations/${orgId}/tax/rates`,
    { taxCodeId: created.id, rateBps, effectiveFrom: "2026-01-01" },
    account.accessToken
  )
  await postNoBody<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes/${created.id}/signoff`,
    account.accessToken
  )
  return postNoBody<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes/${created.id}/activate`,
    account.accessToken
  )
}

/** Arrange helper: a TEST tax code left in DRAFT with one TEST rate (#2254 correction path). */
export async function createDraftTestTaxCode(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  code: string,
  rateBps: number
): Promise<TaxCodeItem> {
  const created = await post<TaxCodeItem>(
    request,
    `/tax/organizations/${orgId}/tax/codes`,
    {
      code,
      nameEn: `TEST ${code}`,
      nameAr: `اختبار ${code}`,
      kind: "VAT",
      direction: "SALES",
      behavior: "ADDED",
    },
    account.accessToken
  )
  await post<unknown>(
    request,
    `/tax/organizations/${orgId}/tax/rates`,
    { taxCodeId: created.id, rateBps, effectiveFrom: "2026-01-01" },
    account.accessToken
  )
  return created
}

/** Reads one tax code back, so a spec can assert the state the UI left behind. */
export async function getTaxCode(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  codeId: string
): Promise<{ id: string; status: string; signedOffAt: string | null }> {
  return get(
    request,
    `/tax/organizations/${orgId}/tax/codes/${codeId}`,
    account.accessToken
  )
}

export interface TaxNamedItem {
  id: string
  code: string
  nameEn: string
  nameAr: string
  nameTranslations?: Record<string, string>
}

/** Arrange helper (#2075): a tax group written with the translations map. */
export async function createTestTaxGroup(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  code: string,
  memberTaxCodeId: string
): Promise<TaxNamedItem> {
  return post<TaxNamedItem>(
    request,
    `/tax/organizations/${orgId}/tax/groups`,
    {
      code,
      nameEn: `TEST ${code}`,
      nameAr: `اختبار ${code}`,
      nameTranslations: { ar: `اختبار ${code}` },
      members: [{ taxCodeId: memberTaxCodeId }],
    },
    account.accessToken
  )
}

/** Arrange helper (#2075): a tax class written with the translations map. */
export async function createTestTaxClass(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  code: string
): Promise<TaxNamedItem> {
  return post<TaxNamedItem>(
    request,
    `/tax/organizations/${orgId}/tax/classes`,
    {
      kind: "ITEM",
      code,
      nameEn: `TEST ${code}`,
      nameAr: `اختبار ${code}`,
      nameTranslations: { ar: `اختبار ${code}` },
    },
    account.accessToken
  )
}

/** Reads the tax lists back (#2075), so a spec can assert the stored map. */
export async function listTaxNamed(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  kind: "codes" | "groups" | "classes"
): Promise<TaxNamedItem[]> {
  const res = await get<{ items: TaxNamedItem[] }>(
    request,
    `/tax/organizations/${orgId}/tax/${kind}`,
    account.accessToken
  )
  return res.items
}

/* ------------------------- HR 08 Recruitment (#472) ------------------------- */

export interface PositionItem {
  id: string
  orgId: string
  code: string
  titleEn: string
  titleAr: string
}

/** Arrange helper: creates an org-structure position through the real API. */
export async function createPosition(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { code: string; titleEn: string; titleAr: string }
): Promise<PositionItem> {
  return post<PositionItem>(
    request,
    `/orgStructure/organizations/${orgId}/hr/positions`,
    data,
    account.accessToken
  )
}

export interface JobOpeningItem {
  id: string
  orgId: string
  positionId: string
  status: string
  headcount: number | null
  hiredCount: number
  remainingCount: number | null
  createdAt: string
}

export async function listJobOpenings(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: JobOpeningItem[]; total: number }> {
  return get<{ items: JobOpeningItem[]; total: number }>(
    request,
    `/recruitment/organizations/${orgId}/hr/recruitment/openings`,
    account.accessToken
  )
}

/** Arrange helper: creates a job opening through the real API (needs hr_recruitment enabled). */
export async function createJobOpening(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    positionId: string
    headcount?: number | null
    descriptionEn?: string | null
    descriptionAr?: string | null
  }
): Promise<JobOpeningItem> {
  return post<JobOpeningItem>(
    request,
    `/recruitment/organizations/${orgId}/hr/recruitment/openings`,
    data,
    account.accessToken
  )
}

export async function openJobOpening(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  jobOpeningId: string
): Promise<JobOpeningItem> {
  return postNoBody<JobOpeningItem>(
    request,
    `/recruitment/organizations/${orgId}/hr/recruitment/openings/${jobOpeningId}/open`,
    account.accessToken
  )
}

export interface ApplicantItem {
  id: string
  orgId: string
  fullName: string | null
  email: string | null
  phone: string | null
  source: string | null
  status: string
  createdAt: string
}

export async function listApplicants(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<{ items: ApplicantItem[]; total: number }> {
  return get<{ items: ApplicantItem[]; total: number }>(
    request,
    `/recruitment/organizations/${orgId}/hr/applicants`,
    account.accessToken
  )
}

/** Arrange helper: creates an applicant through the real API. */
export async function createApplicant(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: {
    fullName: string
    email?: string | null
    phone?: string | null
    source?: string | null
  }
): Promise<{ applicant: ApplicantItem; duplicateWarning: unknown[] }> {
  return post<{ applicant: ApplicantItem; duplicateWarning: unknown[] }>(
    request,
    `/recruitment/organizations/${orgId}/hr/applicants`,
    data,
    account.accessToken
  )
}

export interface ApplicationItem {
  id: string
  orgId: string
  applicantId: string
  openingId: string
  stage: string
  rejectionReason: string | null
  employeeId: string | null
  createdAt: string
}

export async function listApplications(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  openingId?: string
): Promise<{ items: ApplicationItem[]; total: number }> {
  return get<{ items: ApplicationItem[]; total: number }>(
    request,
    `/recruitment/organizations/${orgId}/hr/applications${openingId ? `?openingId=${openingId}` : ""}`,
    account.accessToken
  )
}

/** Arrange helper: creates an application through the real API (consent is captured here, D-REC-12). */
export async function createApplication(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  data: { applicantId: string; openingId: string; consentGiven: boolean }
): Promise<ApplicationItem> {
  return post<ApplicationItem>(
    request,
    `/recruitment/organizations/${orgId}/hr/applications`,
    data,
    account.accessToken
  )
}

export async function moveApplication(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  applicationId: string,
  data: { stage: string; reason?: string | null }
): Promise<ApplicationItem> {
  return post<ApplicationItem>(
    request,
    `/recruitment/organizations/${orgId}/hr/applications/${applicationId}/move`,
    data,
    account.accessToken
  )
}

/** Arrange helper: hires an application through the real API (creates the DRAFT employee exactly once, D-REC-8). */
export async function hireApplication(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  applicationId: string,
  data: {
    firstNameEn: string
    lastNameEn: string
    firstNameAr: string
    lastNameAr: string
    hireDate: string
  }
): Promise<{ application: ApplicationItem; employeeId: string }> {
  return post<{ application: ApplicationItem; employeeId: string }>(
    request,
    `/recruitment/organizations/${orgId}/hr/applications/${applicationId}/hire`,
    data,
    account.accessToken
  )
}
