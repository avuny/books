# TODO — apps/mobile

Execution tracking for multi-step mobile work. Grouped into Todo /
InProgress / Done with dates and timestamps (`YYYY-MM-DD HH:mm`).
Finish one item completely (files, tests, typecheck) before moving
to the next.

## InProgress

- [ ] #954 — mobile app cannot be started locally without a phone
      (owner issue, 2026-12-07; owner: Avuny-Bot-006; branch
      `chore/954-mobile-local-dev-setup-006`, PR to dev, Refs #954)
  - [x] 2026-12-07 16:30 — Verified against current dev (a090eab7):
        no `.watchmanconfig` at the repo root; no preflight/doctor script;
        README had no emulator route and `.env.example` pointed at
        `http://localhost:3000` (wrong port, missing `/api`).
  - [x] 2026-12-07 16:45 — `.watchmanconfig` at the repo root
        (ignores `node_modules`, `dist`, `.turbo`, build output).
  - [x] 2026-12-07 16:50 — `scripts/doctor.mjs` preflight (zero deps):
        Node, pnpm, Watchman, inotify limit, `.watchmanconfig`, installed
        deps, built workspace packages, `.env` / API URL, Android SDK,
        Java 17, emulator binary, adb, connected target, KVM. Exits 1 on
        any required failure. Wired into `dev` (`--no-android`) and
        `android` (full checks) in `package.json`.
  - [x] 2026-12-07 16:55 — `scripts/doctor.test.ts`: 22 vitest tests
        (pure checks + `runChecks` with stubbed system access, including
        the #954 low-inotify failure). All pass.
  - [x] 2026-12-07 17:00 — `.env.example` fixed: emulator default
        `http://10.0.2.2:4000/api` with the port mapping for both local
        server paths (Node 4000, wrangler 8787) and the `/api` requirement.
  - [x] 2026-12-07 17:05 — README rewritten: preflight, install +
        build-workspace-packages steps, emulator route (API 34, `pixel_7`,
        `system-images;android-34;default;x86_64` — same as the CI preview
        job, PR #893), physical-device and iOS-simulator routes, web
        fallback, expanded troubleshooting.
  - [x] 2026-12-07 17:30 — Verified on dev e61b3bb7 (fresh clone,
        `pnpm install --frozen-lockfile` exit 0): workspace packages built
        directly with tsc (the `pnpm --filter ... build` path hits the
        sandbox chown EPERM quirk on its install check — same quirk as the
        2026-12-03 note; on a real machine the pnpm command works);
        mobile typecheck clean; full vitest 67 passed, 3 suites failed —
        pre-existing on clean dev, verified by stash comparison
        (PowerSync module resolution in 2 sync suites; engine.test.ts
        needs EXPO_PUBLIC_API_URL in the test env). `pnpm lint` fails on
        clean dev too (no eslint.config.* in apps/mobile) — pre-existing,
        out of scope.
  - [x] 2026-12-07 17:45 — Metro bundling verified on clean dev:
        `expo export --platform android` exit 0, 3.84 MB Hermes bundle.
        (`expo start` serves and reports running, but a bundle fetch via
        curl was not verified as a client flow — the dev client uses the
        manifest, not that URL. Web fallback is blocked on
        react-native-web, which is not installed — documented in the
        README as a follow-up, not fixed here.)
  - [x] 2026-12-07 18:00 — Rebased onto dev e61b3bb7 (2 new commits,
        docs + platform-site; neither touches these files). Re-ran the
        doctor tests, mobile typecheck and `expo export --platform
        android` on the new base — all pass; the verification notes
        above now read against e61b3bb7.
  - [x] 2026-12-07 18:10 — Draft PR opened to dev:
        https://github.com/avuny/books/pull/961 (branch
        chore/954-mobile-local-dev-setup-006, commit f32c8dea, base
        e61b3bb7, mergeable). Handoff posted on #954 (comment
        7485711978) and status on #117 (comment 7485712681). Refs #954,
        not Closes — the emulator evidence is still open (below).
  - [ ] Emulator evidence (OPEN): a no-phone machine starting the app
        on an emulator by the documented steps, with a screenshot or
        recording. This VM has no emulator and no KVM, so it cannot be
        produced here. Next step once PR #893 (CI emulator preview) merges
        to dev: dispatch the emulator workflow on this branch and attach
        the artifact. Until then the README steps are verified up to the
        Metro-bundling boundary only — do not claim the emulator run.

## Todo

- (none — #954 is the only item in flight)

## Done

- (none yet)
