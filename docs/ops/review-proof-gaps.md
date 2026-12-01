# Merged changes with unresolved review evidence

These items remain part of release readiness even when their PR is merged to dev. A green unrelated suite does not prove new behavior. This record authorizes no deployment, rollback, policy change or account mutation.

## 2026-12-01: module text editor (#391)

Source: https://github.com/avuny/books/pull/391#pullrequestreview-6123609578

Confirmed source defect at reviewed commit `f890ae901f`: new `plans.moduleText` copy keys were added to English but not Arabic. Arabic UI parity is incomplete. The PR was merged without a new commit after review. Runtime appearance has not been inspected, so exact user-visible fallback behavior is unverified.

Missing proof, not confirmed failures:
- Successful text save, unknown-module 404 and permission refusal for the new endpoint.
- Audit contents and rollback when audit writing fails.
- English/Arabic rendered editor inspection.
- Whether pricing and locked-module cards consume edited catalog labels as the editor hint claims.

No activation or production regression has been established by this review. Verify fixes and behavior before a release that includes this change.

## 2026-12-01: grace-end billing banner (#392)

Source: https://github.com/avuny/books/pull/392#pullrequestreview-6123609750

Missing proof, not a confirmed date-calculation defect:
- Past-due subscriptions with and without a past-due start date.
- Configured grace days, zero-day grace and non-past-due subscriptions.
- Agreement between the displayed deadline and lifecycle enforcement.
- English/Arabic dated and fallback banner rendering.

Reviewed commit `b3e0692cd2` was merged without new commits after review. No production activation, wrong deadline in a live account or user-impacting regression has been established. Keep these checks open before release; do not treat the merge itself as evidence.
