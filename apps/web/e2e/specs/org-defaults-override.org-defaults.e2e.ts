import { expect, test } from "@playwright/test"

import {
  holdsOrgDefaultsOverride,
  readNewOrgDefaults,
  resetNewOrgDefaults,
  setNewOrgDefaults,
  SUITE_DEFAULTS,
} from "../support/org-defaults.ts"

/**
 * The override helper's own lifecycle (#1736 review).
 *
 * Nothing else in the suite calls either export, which is how a lock that could never be released
 * survived to review: `resetNewOrgDefaults` called `setNewOrgDefaults`, which asked for a lock its
 * own process was already holding, found a live holder - itself - and threw. A spec that follows the
 * helper's own instruction and resets in `afterAll` would have failed there, and no CI job would
 * have noticed because the `chromium-org-defaults` project matched no files at all.
 *
 * This spec is deliberately the smallest thing that closes that: set, reset, set again. It asserts
 * the lock lifecycle and the write path, and since #1859 the restored value too: the test-only
 * script gained a read mode through the accessor the creation path uses, so no platform admin
 * session is needed to prove the row is back on the suite default after a reset.
 */

test.describe.configure({ mode: "serial" })

const outcome = async (run: () => Promise<void>): Promise<string> =>
  run().then(
    () => "ok",
    (error: unknown) => (error instanceof Error ? error.message : String(error))
  )

test("the defaults override can be set, reset and set again", async () => {
  // A plan that is not the suite default, so the override is a real write rather than a no-op.
  expect(
    await outcome(() =>
      setNewOrgDefaults({ defaultPlanCode: "free", trialDays: 0 })
    ),
    "setting the defaults takes the lock and writes"
  ).toBe("ok")

  expect(
    await readNewOrgDefaults(),
    "the override is really stored, so the read-back below is not vacuous"
  ).toMatchObject({ defaultPlanCode: "free", trialDays: 0 })

  expect(
    await outcome(() => resetNewOrgDefaults()),
    "reset writes and releases without asking for the lock it already holds"
  ).toBe("ok")

  expect(
    await readNewOrgDefaults(),
    "the row is back on the suite default after reset (#1859)"
  ).toEqual(SUITE_DEFAULTS)

  expect(
    await outcome(() =>
      setNewOrgDefaults({ defaultPlanCode: "free", trialDays: 0 })
    ),
    "the lock was released, so the next spec can take it"
  ).toBe("ok")
})

test.afterAll(async () => {
  // Leave the run on the suite default rather than on `free`, so a later file that creates an
  // organisation gets the plan the rest of the suite arranges data through. Guarded: the test above
  // already reset and released, and a reset without the lock now refuses rather than writing blind
  // over a window another worker holds (#1736 review, agent-002).
  if (holdsOrgDefaultsOverride()) await resetNewOrgDefaults()
})
