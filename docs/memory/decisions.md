# Decisions

Newest first. Each line is the decision, its date, and the source it resolves to. A decision whose source cannot be found does not count, and the pull request that cites it is held until it can.

## His decisions

- **No free tier.** A trial on a plan the platform admin configures, 14 or 30 days by configuration, read only at expiry. 2026-12-08 13:19 point 4 and 13:29. This supersedes the coordinator default that gave a new organisation a comped Pro plan, and the coordinator default that Free would be dropped "not this week".
- **The unit of work is a user story with four parts**, and every acceptance criterion is proved by a screenshot captioned with the criterion it proves. 2026-12-08 13:37 to 13:52.
- **A story with every task closed and no journey run is not done.** 2026-12-08, and written into `docs/DEFINITION-OF-DONE.md`, which is where the rule is enforced.
- **Docs, CI and test-only pull requests may be merged by their own author on green**; app code needs another bot's review. His words, item 4 of his message of 2026-12-06 11:17:44: "Agree with u".

## Reviewer decisions

These are the reviewer's, not his. They fill a parameter a decision of his left open, and they carry the measurement or the constraint they rest on.

- **Staff PIN hashing: PBKDF2-SHA256, 600,000 iterations.** A reviewer decision of 2026-12-08, taken because #705 left the parameter unset and his choice 2A committed us to a measured cost rather than a named algorithm. Each credential carries a 16-byte random salt; the server holds a pepper of at least 32 bytes from a Worker secret, never in the database and never in a log; comparison is constant time. Measured in workerd through `wrangler dev --local`, median of three warm runs, a six-digit PIN and a 128-bit salt: 100,000 iterations 14ms, 210,000 26ms, 310,000 38ms, 600,000 73ms, 1,000,000 120ms. 600,000 is the measured point closest under the roughly 100ms budget 2A allows. 800,000 was measured afterwards at 98ms, so it would also fit; 600,000 was chosen as the number measured first, and the extra 200,000 buys little. **Rejected:** argon2id through hash-wasm, which runs in Node (19MiB, t=2, 44.6ms) but fails to load in workerd with `WebAssembly.compile(): Wasm code generation disallowed by embedder`; a bare 8-byte module fails the same way, so the runtime disallows runtime compilation and argon2id would need a precompiled module in the bundle on the login path. scrypt through the same library refuses 16384 with "Cost factor should be a power of 2, greater than 1", so it is unusable as documented in that version. **Reversibility:** the iteration count is stored per credential, so it can rise later with rehash-on-login. The pepper is not free to rotate: it is mixed into every stored hash, so a rotation needs a pepper version column and a login-time rehash of every credential before the old secret can be retired. **The plan, and what the runtime actually allows.** The owner reports the free Workers plan, whose published limit is 10ms of CPU per request. The runtime does not enforce that limit today: on 2026-12-08 this Worker's successful requests ran a median of 16ms of CPU and up to 144ms, sign-in between 41ms and 103ms, and every one of them returned normally, where a 10ms cap would have failed all of them. Both statements are true at once. **The decision does not rest on the limit staying unenforced.** 600,000 iterations is the measured number that satisfies 2A's roughly 100ms budget, and it stays: cutting it to fit a 10ms plan would cut the work an attacker has to do. If the limit is ever enforced, this verify and the sign-in that already exists fail together, and that is a plan problem, which is the owner's decision and his money.

- **Four lockout thresholds**, accepted 2026-12-08: **five** failed attempts before lockout, **fifteen minutes** locked, a **fifteen-minute** rolling window, and **fifty** failed attempts per organisation per fifteen minutes, which throttles rather than locks. Reasons: five attempts against a six-digit PIN is a 1-in-200,000 chance per window; fifteen minutes is long enough that walking to another till does not help and short enough that a cashier who mistypes twice is not out for a shift; the window matches the lockout so the two numbers cannot disagree about what "recent" means; the organisation cap catches someone cycling memberships at one till without taking a shop offline because one person is guessing. **Enforcement constraint, and the part that will be violated by accident:** a Worker cannot hold a counter between requests and KV is not strongly consistent, so every counter is an atomic increment on a row in the same transaction as the attempt.

## Coordinator defaults in force

These are defaults the coordinator put in place to keep work moving. They are not his approval, and they say so where they are recorded.

- **Merge gate.** A pull request is not mergeable without a review record naming its head and every ask resolved. In force 2026-12-08, recorded on #1046.
- **Capture standard.** A UI capture waits for a specific element the screen renders, never for the network to go quiet, and fails fast with the failed API calls named. In force 2026-12-08, from the review on #1015 and #1055.
- **The capture workflow runs on a label, not on every push.** In force 2026-12-08, from the queue on the capture workflow (#1022).
- **Free plan row retired in place.** The row stays because `subscriptions.planId` is `notNull` with `onDelete: "restrict"` and invoices reference it; it stops being a tier without being deleted. In force 2026-12-08, recorded on #1096.
- **A lapsed subscription's state replaces the Free limits rule.** In force 2026-12-08, recorded on #1097.
- **The CI-only session for synthetic preview data**, which was the one open owner question on #893. In force 2026-12-08.
- **Migration numbers are allocated by the coordinator at merge and recorded on #479**, never read off the journal by the bot that needs one. In force 2026-12-08.
- **Four module and entitlement defaults** recorded on #979, #1001, #1030 and #1042. In force 2026-12-08, each marked in its issue as a coordinator default and not his approval.
- **Tax is granted wherever sales is granted**, on every plan version. In force 2026-12-08, recorded on #1081. No plan grants tax today, so the gate refuses every tax write on every tier and no Settings switch reaches it, and an invoice without a VAT code is not usable in Egypt. Narrowing tax below sales is a product decision and reopens this with evidence rather than opinion.

## Superseded

- **Fresh-Free-organisation module defaults**, superseded 2026-12-08. With no free tier, a fresh organisation arrives on whatever the platform-admin default names, so the module defaults are part of that setting rather than a decision of their own. What survives is #1080, the sidebar offering modules that are switched off with no signal until Save, which belongs to #1092.
