import type { APIRequestContext } from "@playwright/test"
import { setModule, uniqueId, type Account } from "./api.ts"
import { API_URL } from "./env.ts"

/**
 * Arrange helper for the performance edit-dialog captures (#1352): one
 * employee, one OPEN review cycle, one ACTIVE goal and one SUBMITTED
 * review, built through the real API the same way the hr-performance
 * journeys arrange them. The statuses are the point: each edit dialog's
 * Status select must open on the record's current status, so the seed
 * walks every record past its create default (goal DRAFT, cycle DRAFT,
 * review DRAFT) before the picture is taken.
 *
 * The modules are switched on through the real module-switch endpoint:
 * capture organizations are entitled to every module (the e2e top plan),
 * so this needs no database helper and no plan change.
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

export interface PerformanceDialogSeed {
  employeeName: string
  goalId: string
  goalTitle: string
  cycleName: string
  draftCycleName: string
  reviewId: string
}

export async function seedPerformanceDialogs(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<PerformanceDialogSeed> {
  // hr_performance depends on hr_core; switch the dependency on first.
  await setModule(request, account, orgId, "hr_core", true)
  await setModule(request, account, orgId, "hr_performance", true)

  const employees = `/employee/organizations/${orgId}/hr/employees`
  const cycles = `/performance/organizations/${orgId}/hr/reviews/cycles`
  const goals = `/performance/organizations/${orgId}/hr/goals`
  const reviews = `/performance/organizations/${orgId}/hr/reviews`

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
    }
  )
  await call(request, account, "PATCH", `${employees}/${employee.id}`, {
    status: "ACTIVE",
  })

  const cycleName = `Capture Cycle ${uniqueId()}`
  const cycle = await call<{ id: string }>(request, account, "POST", cycles, {
    name: cycleName,
    periodStart: "2026-01-01",
    periodEnd: "2026-12-31",
  })
  const openCycle = await call<{ status: string }>(
    request,
    account,
    "PATCH",
    `${cycles}/${cycle.id}`,
    { status: "OPEN" }
  )
  if (openCycle.status !== "OPEN") {
    throw new Error(`seeded cycle is ${openCycle.status}, not OPEN`)
  }

  const goalTitle = `Capture Goal ${uniqueId()}`
  const goal = await call<{ id: string }>(request, account, "POST", goals, {
    title: goalTitle,
    cycleId: cycle.id,
    employeeId: employee.id,
    weightBps: 10000,
  })
  const activeGoal = await call<{ status: string }>(
    request,
    account,
    "PATCH",
    `${goals}/${goal.id}`,
    { status: "ACTIVE" }
  )
  if (activeGoal.status !== "ACTIVE") {
    throw new Error(`seeded goal is ${activeGoal.status}, not ACTIVE`)
  }

  // #1349: a review needs a template (its rating scale), so seed one
  // under the cycle and name it on creation; without it the create
  // refuses with HR_REVIEW_TEMPLATE_REQUIRED and the performance
  // capture group fails before any frame is taken.
  const template = await call<{ id: string }>(
    request,
    account,
    "POST",
    `${cycles}/${cycle.id}/templates`,
    {
      name: `Capture Template ${uniqueId()}`,
      sections: [
        { key: "impact", title: "Impact", description: null, sortOrder: 0 },
      ],
      ratingScale: {
        min: 1,
        max: 5,
        labels: [{ value: 1, label: "Needs improvement" }],
      },
    }
  )
  const review = await call<{ id: string }>(request, account, "POST", reviews, {
    cycleId: cycle.id,
    employeeId: employee.id,
    templateId: template.id,
  })
  await call(request, account, "PATCH", `${reviews}/${review.id}`, {
    status: "IN_PROGRESS",
  })
  const submittedReview = await call<{ status: string }>(
    request,
    account,
    "PATCH",
    `${reviews}/${review.id}`,
    { status: "SUBMITTED" }
  )
  if (submittedReview.status !== "SUBMITTED") {
    throw new Error(`seeded review is ${submittedReview.status}, not SUBMITTED`)
  }

  // #1353: a second cycle left DRAFT, so its detail header carries the
  // named Open action the transition captures photograph.
  const draftCycleName = `Capture Draft Cycle ${uniqueId()}`
  const draftCycle = await call<{ status: string }>(
    request,
    account,
    "POST",
    cycles,
    {
      name: draftCycleName,
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
    }
  )
  if (draftCycle.status !== "DRAFT") {
    throw new Error(`seeded draft cycle is ${draftCycle.status}, not DRAFT`)
  }

  return {
    employeeName: `${employeeFirstName} Employee`,
    goalId: goal.id,
    goalTitle,
    cycleName,
    draftCycleName,
    reviewId: review.id,
  }
}
