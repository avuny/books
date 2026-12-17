import type { APIRequestContext } from "@playwright/test"
import { setModule, uniqueId, type Account } from "./api.ts"
import { API_URL } from "./env.ts"

/**
 * Arrange helper for the draft leave/expense detail captures (#1425,
 * harness gap #1477): one employee, one ACTIVE leave type with balance,
 * one DRAFT leave request, one ACTIVE expense category and one DRAFT
 * expense claim, built through the real API the same way the hr-leave /
 * hr-expenses journeys arrange them. Draft is the point: the detail
 * headers must offer Submit (and Cancel) on a draft, so the seed stops
 * at create and asserts both records are still DRAFT before the picture.
 *
 * The modules are switched on through the real module-switch endpoint:
 * capture organizations are entitled to every module (the e2e top plan),
 * so this needs no database helper and no plan change (performance
 * precedent, `support/performance.ts`).
 */

interface Envelope<T> {
  success: boolean
  data: T
}

async function call<T>(
  request: APIRequestContext,
  account: Account,
  method: "POST" | "PATCH",
  path: string,
  data: unknown
): Promise<T> {
  const res = await request.fetch(`${API_URL}/api${path}`, {
    method,
    data,
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as Envelope<T>
  if (!res.ok() || !body.success) {
    throw new Error(
      `${method} ${path} failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return body.data
}

export interface DraftSubmitSeed {
  employeeName: string
  leaveRequestId: string
  leaveReason: string
  expenseClaimId: string
  expenseDescription: string
}

export async function seedDraftLeaveAndExpense(
  request: APIRequestContext,
  account: Account,
  orgId: string,
  // #1499: link the seeded employee to this user so My HR (/hr/me)
  // lists the seeded request on its leave card.
  linkedUserId?: string
): Promise<DraftSubmitSeed> {
  // hr_leave depends on hr_core + hr_attendance; hr_expenses on hr_core.
  await setModule(request, account, orgId, "hr_core", true)
  await setModule(request, account, orgId, "hr_attendance", true)
  await setModule(request, account, orgId, "hr_leave", true)
  await setModule(request, account, orgId, "hr_expenses", true)

  const employees = `/employee/organizations/${orgId}/hr/employees`
  const leaveTypes = `/leave/organizations/${orgId}/hr/leave-types`
  const leaveLedger = `/leave/organizations/${orgId}/hr/leave-ledger`
  const leaveRequests = `/leave/organizations/${orgId}/hr/leave-requests`
  const categories = `/expenses/organizations/${orgId}/hr/expense-categories`
  const claims = `/expenses/organizations/${orgId}/hr/expenses`

  const employeeFirstName = `Capture ${uniqueId()}`
  const employee = await call<{ id: string }>(
    request,
    account,
    "POST",
    employees,
    {
      firstNameEn: employeeFirstName,
      lastNameEn: "Employee",
      firstNameAr: "موظف",
      lastNameAr: "التقاط",
      hireDate: "2026-01-05",
      ...(linkedUserId ? { userId: linkedUserId } : {}),
    }
  )
  await call(request, account, "PATCH", `${employees}/${employee.id}`, {
    status: "ACTIVE",
  })

  const suffix = uniqueId().slice(0, 8).toUpperCase()
  const leaveType = await call<{ id: string }>(
    request,
    account,
    "POST",
    leaveTypes,
    {
      code: `ANNUAL_${suffix}`,
      nameEn: `Annual leave ${suffix}`,
      nameAr: "إجازة سنوية",
      paid: true,
      requiresAttachment: false,
      maxConsecutiveDays: null,
    }
  )
  await call(request, account, "PATCH", `${leaveTypes}/${leaveType.id}`, {
    status: "ACTIVE",
  })
  // 10 days of balance (20 integer half-day units), so the draft is a
  // submittable request and not a balance refusal waiting to happen.
  await call(request, account, "POST", `${leaveLedger}/adjust`, {
    employeeId: employee.id,
    leaveTypeId: leaveType.id,
    entryType: "ADJUSTMENT",
    quantityHalfUnits: 20,
    reason: "Capture seed",
    effectiveDate: "2026-01-01",
  })

  const leaveReason = `Capture leave ${uniqueId()}`
  const leaveRequest = await call<{ id: string; status: string }>(
    request,
    account,
    "POST",
    leaveRequests,
    {
      employeeId: employee.id,
      leaveTypeId: leaveType.id,
      startDate: "2027-01-04",
      endDate: "2027-01-05",
      reason: leaveReason,
    }
  )
  if (leaveRequest.status !== "DRAFT") {
    throw new Error(`seeded leave request is ${leaveRequest.status}, not DRAFT`)
  }

  const category = await call<{ id: string }>(
    request,
    account,
    "POST",
    categories,
    {
      code: `TRAVEL_${suffix}`,
      nameEn: `Travel ${suffix}`,
      nameAr: "سفر",
      descriptionEn: null,
      descriptionAr: null,
      expenseMappingKey: null,
      requiresReceipt: false,
      approvalThresholdMinor: null,
    }
  )
  await call(request, account, "PATCH", `${categories}/${category.id}`, {
    status: "ACTIVE",
  })

  const expenseDescription = `Capture expense ${uniqueId()}`
  const claim = await call<{ id: string; status: string }>(
    request,
    account,
    "POST",
    claims,
    {
      employeeId: employee.id,
      currency: "USD",
      lines: [
        {
          categoryId: category.id,
          expenseDate: "2026-12-01",
          description: expenseDescription,
          amountMinor: "12500",
        },
      ],
      note: expenseDescription,
    }
  )
  if (claim.status !== "DRAFT") {
    throw new Error(`seeded expense claim is ${claim.status}, not DRAFT`)
  }

  return {
    employeeName: `${employeeFirstName} Employee`,
    leaveRequestId: leaveRequest.id,
    leaveReason,
    expenseClaimId: claim.id,
    expenseDescription,
  }
}
