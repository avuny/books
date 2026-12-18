# Mobile emulator preview (CI native preview for #439)

Issue #790 · owner decision 2026-12-05: PR #439 needs a **native**
preview produced by a CI job running the app on an emulator. A web
export or hand-run screenshot is **not** sufficient, and #439 stays
unmerged until the native captures exist and are inspected by Bot-001.

## What the job is

Workflow: `.github/workflows/mobile-emulator-preview.yml` (job
`preview`, `ubuntu-latest`, ~60 min timeout). It is **not** a required
check — per #790 it stays out of the required checks until it has
passed three consecutive runs, and the three run ids are then reported
on #790.

1. Installs Node 22 / pnpm 11.25 / Java 17 / Android SDK, then
   `pnpm install --frozen-lockfile` and builds the workspace packages
   the mobile app imports (`@avuny/contracts`, `@avuny/sync`, ... export
   `dist/`).
2. Installs Maestro 2.13.0 (pinned via `MAESTRO_VERSION`) and runs
   `maestro check-syntax` over the flows — static validation, no device.
3. Builds the real native app: `expo prebuild --platform android
   --clean`, then Gradle `assembleRelease`. The release build embeds
   the JS bundle, so no Metro server is needed at run time. This is
   **not** Expo Go: Expo Go cannot load the native PowerSync/SQLite
   adapters the app depends on. No EAS account or token is involved;
   nothing is uploaded to Expo.
4. Starts the disposable test Postgres (`apps/server/docker-compose.test.yml`,
   same as the integration job) and seeds a deterministic preview org
   (`apps/server/src/api/test-support/preview-seed.ts`): system data
   from the real migrations, one owner + org through the real sign-up /
   org endpoints, accounting/sales/purchasing modules + chart of
   accounts, three items, two customers, one vendor. The seed manifest
   (org id + test-only credentials) is written to `$RUNNER_TEMP` only —
   never logged, never uploaded, never committed.
5. Boots a pinned emulator (API 34, x86_64, `default` (AOSP), Pixel 7
   profile, `reactivecircus/android-emulator-runner@v2`), starts the
   local test server, installs the APK, and runs the Maestro flows
   from `apps/mobile/e2e-maestro/`. Everything that needs the emulator
   lives in `apps/mobile/scripts/ci-emulator-run.sh`, because the
   action kills the emulator when its step ends — see below.
6. Uploads one named artifact, `mobile-emulator-preview-<run number>`
   (retention 30 days): screenshots, logcat, server log, Maestro logs.
   The reviewed capture set is additionally committed under
   `apps/mobile/docs/p8-review/` so it survives artifact expiry.

## Backend route

The server runs **locally in CI** (the real Hono app against the test
Postgres, via `test:e2e-server`), and the emulator reaches it as
`http://10.0.2.2:4000/api` — 10.0.2.2 is the emulator's alias for the
host loopback, and `/api` is required by the mobile API client
(`apps/mobile/src/api/client.ts` throws without it and 404s without
the prefix). `EXPO_PUBLIC_API_URL` is baked into the app at build
time, so the workflow sets it for the prebuild/Gradle steps, not just
at run time. `EXPO_PUBLIC_POWERSYNC_URL` stays empty: there is no
PowerSync instance, and the app runs on the expo-sqlite + outbox
fallback. The `eas.json` preview profile points at
`https://api-staging.avuny.example`, which has no live API behind it —
the job deliberately does not use it.

## Driver: why Maestro

| Option | Verdict |
| --- | --- |
| **Maestro (chosen)** | Declarative YAML flows, no test code to compile, first-class Expo/RN support, `testID` selectors map to RN `testID`, `toggleAirplaneMode` is built in, `check-syntax` validates flows in CI without a device, single static binary install, pinned version. The team writes flows, not a harness. |
| Detox | Strong RN integration, but needs a test build with its native instrumentation, a JS test runner, and per-version native setup; heavier for a screenshot job whose flows are mostly navigation + captures. |
| Appium / WebdriverIO | Most flexible, most setup: drivers, capabilities, client libraries. Overkill for tap/assert/screenshot flows. |
| Maestro Cloud | Hosted devices, but sends the app + runs outside our runners; the job must stay self-contained on GitHub runners with the local test server. Not used. |
| `expo export --platform web` + browser screenshots | Explicitly ruled out by the owner decision. Not native, does not count. |

## The emulator phase (read before editing the workflow)

- The whole emulator phase runs in one plain `run:` step,
  `apps/mobile/scripts/ci-emulator-run.sh`: AVD creation (pixel_7,
  API 34, default (AOSP), x86_64), emulator launch + boot wait (600s),
  test server, APK install, Maestro. It used to run inside the
  `reactivecircus/android-emulator-runner` action; the action was
  removed after it failed its step in ~60s on four consecutive runs
  (47532782898, 47536120167, 47539378202, 47545510420) with the
  script never running, while every phase it wraps was proven good
  beforehand — and its launch error lives only in the job log. The
  direct launch keeps the emulator's own stderr in
  `preview-artifacts/emulator.log` (uploaded + reported on the PR
  on failure).
- Background processes do not survive across steps: the test server
  is started *inside* `ci-emulator-run.sh`, as is the emulator
  itself (killed by the script's EXIT trap). The Postgres container
  does survive (Docker daemon), which is why the DB starts in an
  earlier step — same pattern as `tests.yml`.
- Maestro screenshots go to `--test-output-dir`
  (`preview-artifacts/maestro-output`); the runner script also copies
  any stray `*.png` into `preview-artifacts/screenshots/`.

## Runner-image gaps the workflow works around (verified in CI)

The `ubuntu-latest` image does not ship everything the emulator
needs; the workflow installs or fixes each gap explicitly instead of
assuming the action covers it:

- **`/dev/kvm` exists but is not usable by the runner user**
  (`crw-rw---- root:kvm`, runner user not in the `kvm` group).
  The preflight step runs `sudo chmod 666 /dev/kvm` and gates on a
  read/write test. Without this the action's own KVM check fails and
  it falls back to software emulation, which times out the boot.
  This is a permissions gap, not a missing-KVM gap: do not report
  the runner as lacking KVM.
- **The emulator binary is not preinstalled.** The image ships
  cmdline-tools, platform-tools, build-tools and platforms, but no
  `emulator/` directory. The workflow installs `emulator` and the
  pinned system image (`system-images;android-34;default;x86_64`)
  explicitly in the SDK-packages step and asserts both exist; it
  also installs `build-tools;37.0.0` (kept from the earlier
  action-based setup; the Gradle build itself uses the
  buildToolsVersion the generated project declares).
- **Missing shared libraries.** The emulator's QEMU binary links
  PulseAudio/ALSA client libraries the image does not ship
  (`libpulse.so.0` was the first proven missing). The workflow
  installs `libpulse0` + `libasound2t64` and the verify step runs
  `ldd` over the QEMU and launcher binaries, failing with the names
  of any still-missing libraries.
- **Launcher ANR under first-boot load.** The `google_apis` image
  runs Play services + system apps through dexopt/downloads for a
  couple of minutes after boot; on 2 vCPUs with SwiftShader that
  starved the Pixel Launcher into an "isn't responding" dialog,
  which covers the screen and fails the smoke assertion even though
  the app itself launched (runs 47559721457, 47563052250:
  `visible-texts.txt` showed the dialog, package `android`). The
  job therefore uses the leaner AOSP `default` image (the app needs
  no Play services), waits 45s after boot for first-boot setup to
  settle, dismisses an already-present ANR dialog in the runner
  script, and the smoke flow taps "Wait" conditionally between
  three 20s waits (`runFlow`/`when: visible`).

## Flows

- `apps/mobile/e2e-maestro/smoke.yaml` — runs on every run, no
  session needed: the app launches to the sign-in scaffold. It
  deliberately contains no `assertVisible`: the bare scaffold
  renders its only Text at the very top of the window (bounds
  `[0,0][1080,51]` on the Pixel 7 emulator), underneath the status
  bar, so Android reports it as not visible to the user and
  Maestro's visibility assertion can never pass on the dev tree,
  even though the app launched and rendered (runs 47569115142,
  47572369580). The gate is the runner script's hierarchy check
  instead: it polls the uiautomator dump for the title node
  (`signIn.title` on dev, "Welcome back" on #439) with non-zero
  bounds and fails the step if it never appears. This is a
  scaffold layout quirk, not a boot failure; the #439 redesign
  replaces the sign-in screen. The capture flow still uses
  Maestro visibility assertions on real screens, which render in
  the visible area.
- `apps/mobile/e2e-maestro/preview-captures.yaml` — the full #790 set:
  four tabs with the Create action in the middle slot, Create bottom
  sheet, Home widgets, the More launcher reached from the header, Items
  list → item detail, notifications empty state, offline + reconnect,
  en/ar, light/dark. Runs only when `PREVIEW_CAPTURES_ENABLED=true`
  (workflow_dispatch input `preview_captures`, or the repo variable of
  the same name). **Currently disabled** — see the auth gate below.
  Its header lists every selector that is still unverified
  (More theme/language rows render untranslated keys; the Create-sheet
  close is a scrim tap; the Arabic pass is screenshot-only).

## The auth gate (approved and implemented)

`useSession()` returns null and the sign-in screen is a bare
scaffold, and the server seed has no org/user/login. The question was
asked in #788 (comment 7438318221) with recommended answer **(b)**:
the job injects a session through a preview-only/dev-only hook (a
build flag seeding a session for the emulator run only, never in a
shipped build); real auth wiring stays its own follow-up. Khaled
approved it (Decisions log on #479, verified message 2026-12-09
14:24 EET), and the hook is implemented in
`apps/mobile/src/lib/auth/preview-session.ts`:

- The hook's shape is fixed by the #439 tree: the token lives
  in SecureStore under `SESSION_TOKEN_KEY` (`avuny.accessToken`),
  `setAuthToken()` wires the API client, and `OrgProvider` picks the
  first org from `GET /organization-users/me/organizations` — no org
  selection UI is needed for the preview. The hook signs in fresh at
  launch with the deterministic preview credentials the seed creates
  (`preview@example.com` / the test password in
  `apps/server/src/api/test-support/factories.ts`), which the workflow
  passes as build-time env vars (`EXPO_PUBLIC_PREVIEW_IDENTIFIER`,
  `EXPO_PUBLIC_PREVIEW_PASSWORD`) only when the capture set is
  enabled; the mobile code holds no credential literal, so a build
  without those vars contains no preview credential at all. The
  preview build flag `EXPO_PUBLIC_PREVIEW_SESSION=1` gates it, and
  the flag is never set in a shipped build. When the flag is off,
  `useSession()` behaves exactly as before (null, no network call).
- Then flip `PREVIEW_CAPTURES_ENABLED` on (dispatch input or repo
  variable), watch the capture flow run on the PR, fix its unverified
  selectors from `maestro hierarchy`, and commit the reviewed set
  under `apps/mobile/docs/p8-review/`.

## Running it locally

Prerequisites: Java 17, Android SDK + an x86_64 emulator (API 34),
Docker, pnpm 11.25, Maestro 2.13.0 (`MAESTRO_VERSION=2.13.0 curl -Ls
https://get.maestro.mobile.dev | bash`).

```sh
# 1. Test database + deterministic seed (from the repo root)
docker compose -f apps/server/docker-compose.test.yml up -d --wait
pnpm --filter @avuny/books-server exec tsx src/api/test-support/preview-seed.ts --out /tmp/preview-seed.json

# 2. Native build (embeds EXPO_PUBLIC_API_URL for the emulator)
cd apps/mobile
EXPO_PUBLIC_API_URL=http://10.0.2.2:4000/api npx expo prebuild --platform android --clean
./android/gradlew -p android assembleRelease

# 3. Server, emulator, install, flows (three terminals or background the server)
pnpm --filter @avuny/books-server exec tsx src/api/test-support/e2e-server.ts  # PORT=4000
adb install -r android/app/build/outputs/apk/release/app-release.apk
maestro test e2e-maestro/smoke.yaml
PREVIEW_CAPTURES_ENABLED=true maestro test e2e-maestro/preview-captures.yaml
```

Debug a failing flow without the emulator dance: `maestro
hierarchy` dumps the live element tree (find the real text/testID),
`maestro studio` is the visual inspector, and `maestro check-syntax
e2e-maestro/*.yaml` validates flow files statically. Screenshots from
a local run land in the directory Maestro was run from unless
`--test-output-dir` is given.

## Release signing

`assembleRelease` signs with the debug keystore when no release
keystore is configured (Expo prebuild template default). That is
correct for a throwaway CI preview APK — it is never distributed —
but if a future SDK/template change makes the release build demand a
real signing config, the fix belongs in the workflow (generate a
throwaway keystore in the job), not in a committed keystore file.

## Known native-only gaps (not hidden)

- **Auth is a scaffold, except for the preview hook.** No session,
  no sign-in form, no token is ever written in normal builds; the
  only exception is the preview-only session hook
  (`src/lib/auth/preview-session.ts`), which signs in with the
  deterministic preview credentials only when the
  `EXPO_PUBLIC_PREVIEW_SESSION` build flag is set by the emulator
  workflow. Real auth wiring is its own follow-up.
- **Sync engine never runs.** The engine has zero app call sites, so
  the offline pass can only prove local data still renders and the
  app refreshes on reconnect — it cannot prove a queued write survives
  offline, because no write can be queued from the UI yet. That
  evidence waits on sync startup wiring (separate step, parked).
- **Notifications have no backend.** The notifications screen honestly
  reports that; it is used as the empty/error state, not faked.
- **More theme/language rows are untranslated keys** until a contracts
  `more` namespace lands; the flow taps the raw keys.
- **RTL flips on cold start only** (no reload API in the app); the
  flow relaunches the app after a language switch.
- **No iOS run.** The job is Android-only; iOS preview is out of scope
  for #790.
- **PowerSync is not exercised.** No live instance exists; the job runs
  the expo-sqlite + outbox fallback. An empty `EXPO_PUBLIC_POWERSYNC_URL`
  is tolerated by design, not an error: `connectPowerSyncWithServer`
  (`apps/mobile/src/lib/sync/powersync.ts`) returns
  `{ connected: false, reason: 'no-endpoint' }` and never throws, the
  caller keeps using checkpoint pull, and writes go through
  `POST /sync/mutations`. (The engine has zero app call sites, so
  nothing connects at startup anyway.)
