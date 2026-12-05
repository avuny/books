#!/usr/bin/env bash
# Emulator phase of the mobile-emulator-preview workflow (#790).
#
# Runs INSIDE the android-emulator-runner step: that action kills the
# emulator when the step ends, so the test server, APK install and
# Maestro all happen here, in this one shell. The workflow calls this
# file as a single line — the action splits its `script:` input on
# newlines and runs each line in a separate `sh -c`, so this logic
# must not live inline in the workflow file.
#
# Layout:
#   preview-artifacts/            uploaded by the workflow (always)
#     server.log                  the local test server's stdout/stderr
#     logcat.txt                  adb logcat for the whole run
#     maestro-smoke.log           Maestro smoke flow output
#     maestro-captures.log        Maestro capture flow output (only when enabled)
#     screenshots/*.png           takeScreenshot output
#     seed-summary.txt            redacted seed summary (org id, counts — no token, no password)
#
# The seed manifest ($RUNNER_TEMP/preview-seed.json) carries test-only
# credentials for a disposable database. It is NEVER printed, NEVER
# copied into preview-artifacts, and NEVER uploaded.
set -euo pipefail

ROOT="${GITHUB_WORKSPACE:-$(pwd)}"
ARTIFACTS="$ROOT/preview-artifacts"
mkdir -p "$ARTIFACTS/screenshots"
cd "$ROOT"

# Marker written before anything else that can fail: if a later
# diagnostic comment contains script-start.txt, this script ran;
# if it does not, the emulator-runner action failed before running
# the script at all (run 47539378202: the emulator step failed in
# 58s with no server.log, so it was unclear which side failed).
echo "script started at $(date -u +%FT%TZ), RUNNER_TEMP=${RUNNER_TEMP:-<unset>}" > "$ARTIFACTS/script-start.txt"

SERVER_PID=""
cleanup() {
  if [ -n "$SERVER_PID" ]; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "== preview: seed manifest (redacted) =="
if [ ! -f "${RUNNER_TEMP:-/tmp}/preview-seed.json" ]; then
  {
    echo "preview-seed.json missing under RUNNER_TEMP=${RUNNER_TEMP:-<unset>}"
    echo "--- RUNNER_TEMP listing ---"
    ls -la "${RUNNER_TEMP:-/tmp}" 2>&1 | head -20
    echo "--- /tmp listing ---"
    ls -la /tmp/preview-seed.json 2>&1
  } | tee "$ARTIFACTS/manifest-check.txt"
  echo "preview-seed.json is missing — the seed step did not run" >&2
  exit 1
fi
node -e "
  const fs = require('node:fs');
  const m = JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP + '/preview-seed.json', 'utf8'));
  console.log('org: ' + m.orgId + ' (' + m.orgName + ')');
  console.log('owner: ' + m.ownerIdentifier);
  console.log('items: ' + m.items.length + ', customers: ' + m.customers.length + ', vendors: ' + m.vendors.length);
" | tee "$ARTIFACTS/seed-summary.txt"

echo "== preview: starting the local test server (port $PREVIEW_API_PORT) =="
PORT="${PREVIEW_API_PORT:-4000}" pnpm --filter @avuny/books-server exec tsx src/api/test-support/e2e-server.ts >"$ARTIFACTS/server.log" 2>&1 &
SERVER_PID=$!
for _ in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PREVIEW_API_PORT:-4000}/" || true)"
  if [ -n "$code" ] && [ "$code" != "000" ]; then
    echo "server is up (HTTP $code)"
    break
  fi
  sleep 2
done
if ! kill -0 "$SERVER_PID" 2>/dev/null; then
  echo "test server exited during startup — see preview-artifacts/server.log" >&2
  exit 1
fi

echo "== preview: installing the native app =="
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
if [ ! -f "$APK" ]; then
  echo "APK not found at $APK — the gradle build step did not produce it" >&2
  exit 1
fi
adb wait-for-device
adb install -r "$APK"

echo "== preview: capturing logcat =="
adb logcat -c
adb logcat >"$ARTIFACTS/logcat.txt" 2>&1 &
LOGCAT_PID=$!

# Maestro writes screenshots/recordings/debug output to --test-output-dir.
# Run it from the repo root so flow-relative paths resolve there.
echo "== preview: Maestro smoke flow (app launches to the sign-in scaffold) =="
set +e
maestro test --test-output-dir "$ARTIFACTS/maestro-output" "$ROOT/apps/mobile/e2e-maestro/smoke.yaml" 2>&1 | tee "$ARTIFACTS/maestro-smoke.log"
SMOKE_RC=${PIPESTATUS[0]}
set -e
if [ "$SMOKE_RC" -ne 0 ]; then
  echo "smoke flow failed (exit $SMOKE_RC) — see maestro-smoke.log and logcat.txt" >&2
fi

CAPTURES_RC=0
if [ "${PREVIEW_CAPTURES_ENABLED:-}" = "true" ]; then
  echo "== preview: Maestro capture flow (full set, #790) =="
  set +e
  maestro test --test-output-dir "$ARTIFACTS/maestro-output" "$ROOT/apps/mobile/e2e-maestro/preview-captures.yaml" 2>&1 | tee "$ARTIFACTS/maestro-captures.log"
  CAPTURES_RC=${PIPESTATUS[0]}
  set -e
  if [ "$CAPTURES_RC" -ne 0 ]; then
    echo "capture flow failed (exit $CAPTURES_RC) — see maestro-captures.log and logcat.txt" >&2
  fi
else
  echo "== preview: full capture set SKIPPED (PREVIEW_CAPTURES_ENABLED is not 'true') =="
  echo "The capture set needs the preview-only session hook (owner decision pending in #788)."
  echo "Enable it with workflow_dispatch input preview_captures, or the repo variable PREVIEW_CAPTURES_ENABLED=true."
fi

# Defensive collect: if a Maestro version writes screenshots next to
# the flow or the cwd instead of --test-output-dir, gather them.
find "$ROOT" -maxdepth 2 -name '*.png' -newer "$ARTIFACTS/seed-summary.txt" -exec cp -n {} "$ARTIFACTS/screenshots/" \; 2>/dev/null || true
find "$ARTIFACTS/maestro-output" -name '*.png' -exec cp -n {} "$ARTIFACTS/screenshots/" \; 2>/dev/null || true

kill "$LOGCAT_PID" 2>/dev/null || true
adb logcat -d >>"$ARTIFACTS/logcat.txt" 2>/dev/null || true

echo "== preview: artifact contents =="
find "$ARTIFACTS" -type f | sort

if [ "$SMOKE_RC" -ne 0 ]; then
  exit "$SMOKE_RC"
fi
exit "$CAPTURES_RC"
