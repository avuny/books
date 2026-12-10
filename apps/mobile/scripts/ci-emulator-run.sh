#!/usr/bin/env bash
# Emulator phase of the mobile-emulator-preview workflow (#790).
#
# Runs as ONE plain `run:` step (not inside the
# android-emulator-runner action): the action failed its emulator
# step in ~60s on four consecutive runs (47532782898, 47536120167,
# 47539378202, 47542292967) with this script never running — no
# script-start marker, no server.log — while every phase the action
# wraps was proven good beforehand (KVM readable/writable after the
# preflight chmod, emulator binary present with a clean ldd, system
# image present, AVD creatable). The action swallows its own
# sdkmanager output and its launch error lives only in the job log,
# so the failure was not diagnosable from the workflow. Launching
# the emulator directly here keeps the emulator's own stderr in
# preview-artifacts/emulator.log (uploaded + reported) and the boot
# wait explicit. If the direct launch proves the action was the
# problem, this stays; if the emulator itself fails, its log names
# the cause.
#
# Layout:
#   preview-artifacts/            uploaded by the workflow (always)
#     emulator.log                the emulator process stdout/stderr
#     avd-create.log              avdmanager output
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
# diagnostic comment contains script-start.txt, this script ran.
echo "script started at $(date -u +%FT%TZ), RUNNER_TEMP=${RUNNER_TEMP:-<unset>}" > "$ARTIFACTS/script-start.txt"

ANDROID_HOME="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
# Pin the AVD home explicitly: newer cmdline-tools default to
# $HOME/.config/.android when ANDROID_AVD_HOME is unset (run
# 47551075669 created the AVD at /home/runner/.config/.android/avd,
# so the config append below — addressed at $HOME/.android/avd —
# failed the script in 2s). The emulator-runner action sets this
# same value, so pinning it keeps every step on one location.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
AVD_NAME="${PREVIEW_AVD_NAME:-test}"
EMULATOR_PORT="${EMULATOR_PORT:-5554}"
BOOT_TIMEOUT="${PREVIEW_BOOT_TIMEOUT:-600}"

EMULATOR_PID=""
SERVER_PID=""
cleanup() {
  if [ -n "$SERVER_PID" ]; then
    kill "$SERVER_PID" 2>/dev/null || true
  fi
  if [ -n "$EMULATOR_PID" ]; then
    adb -s "emulator-$EMULATOR_PORT" emu kill 2>/dev/null || true
    kill "$EMULATOR_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "== preview: creating the AVD ($AVD_NAME, pixel_7, API 34 default x86_64) =="
# Same command the emulator-runner action runs (force-recreate, no
# custom hardware profile). Output is tee'd so a creation failure
# names itself in the artifact instead of failing silently.
echo no | avdmanager create avd --force -n "$AVD_NAME" --package 'system-images;android-34;default;x86_64' --device 'pixel_7' 2>&1 | tee "$ARTIFACTS/avd-create.log"
{
  printf 'hw.cpu.ncore=2\n'
  printf 'hw.ramSize=4096M\n'
  printf 'hw.heapSize=512M\n'
  printf 'disk.dataPartition.size=8192M\n'
} >> "$ANDROID_AVD_HOME/$AVD_NAME.avd/config.ini"

echo "== preview: launching the emulator (port $EMULATOR_PORT) =="
"$ANDROID_HOME/emulator/emulator" -port "$EMULATOR_PORT" -avd "$AVD_NAME" -no-snapshot -no-snapshot-save -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim >"$ARTIFACTS/emulator.log" 2>&1 &
EMULATOR_PID=$!

echo "== preview: waiting for boot (up to ${BOOT_TIMEOUT}s) =="
BOOTED=0
for _ in $(seq 1 "$((BOOT_TIMEOUT / 2))"); do
  if ! kill -0 "$EMULATOR_PID" 2>/dev/null; then
    echo "emulator process exited during boot — see preview-artifacts/emulator.log" >&2
    tail -60 "$ARTIFACTS/emulator.log" >&2 || true
    exit 1
  fi
  if [ "$(adb -s "emulator-$EMULATOR_PORT" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; then
    BOOTED=1
    break
  fi
  sleep 2
done
if [ "$BOOTED" -ne 1 ]; then
  echo "Timeout waiting for emulator to boot (>${BOOT_TIMEOUT}s) — see preview-artifacts/emulator.log" >&2
  tail -60 "$ARTIFACTS/emulator.log" >&2 || true
  exit 1
fi
echo "emulator booted"
adb -s "emulator-$EMULATOR_PORT" shell input keyevent 82
adb -s "emulator-$EMULATOR_PORT" shell settings put global window_animation_scale 0.0
adb -s "emulator-$EMULATOR_PORT" shell settings put global transition_animation_scale 0.0
adb -s "emulator-$EMULATOR_PORT" shell settings put global animator_duration_scale 0.0

# Let first-boot setup settle before launching the app. The
# google_apis image ran Play services + system apps through
# dexopt/downloads for a couple of minutes after boot_completed,
# and on 2 vCPUs with SwiftShader that starved the Pixel Launcher
# into an ANR dialog ("Pixel Launcher isn't responding"), which
# covers the screen and fails the smoke assertion even though the
# app itself launched (runs 47559721457 and 47563052250:
# visible-texts.txt showed the ANR dialog, package android, not
# the app). The image is now the leaner AOSP default target, but
# the settle + the ANR dismissal below stay as a safety net.
echo "== preview: letting first-boot setup settle (45s) =="
sleep 45
# If an ANR dialog is already up, tap its "Wait" button (centre of
# the node with text="Wait" in the uiautomator dump) so the app
# becomes the visible window again.
if adb shell uiautomator dump /sdcard/window_dump.xml >/dev/null 2>&1; then
  adb pull /sdcard/window_dump.xml "$ARTIFACTS/window_dump.xml" >/dev/null 2>&1 || true
  if grep -q "isn't responding" "$ARTIFACTS/window_dump.xml" 2>/dev/null; then
    echo "ANR dialog present — tapping Wait"
    python3 -c "
import re, subprocess, sys
xml = open('$ARTIFACTS/window_dump.xml').read()
m = re.search(r'<node[^>]*text=\"Wait\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"', xml)
if not m:
    m = re.search(r'<node[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"[^>]*text=\"Wait\"', xml)
if m:
    x1, y1, x2, y2 = map(int, m.groups())
    subprocess.run(['adb', 'shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)], check=False)
    print('tapped Wait at', (x1 + x2) // 2, (y1 + y2) // 2)
else:
    print('Wait button not found in dump', file=sys.stderr)
"
    sleep 5
  fi
fi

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
# The smoke gate is the hierarchy, not a Maestro visibility
# assertion. The bare sign-in scaffold renders its only Text at
# the very top of the window (bounds [0,0][1080,51] on the Pixel 7
# emulator), underneath the status bar, so Android reports it as
# not visible to the user and Maestro's assertVisible can never
# pass on the dev tree — even though the app launched and rendered
# (run 47569115142: node present, enabled, non-zero bounds, assert
# still failed; run 47572369580 proved it with title-node.txt).
# So: poll the hierarchy for the title node (dev: signIn.title,
# #439: "Welcome back") with non-zero bounds. The node is the
# proof the app booted and rendered its first screen.
echo "== preview: smoke gate — waiting for the first-screen node in the hierarchy =="
TITLE_RC=1
for _ in $(seq 1 20); do
  adb shell uiautomator dump /sdcard/window_dump.xml >/dev/null 2>&1 || true
  adb pull /sdcard/window_dump.xml "$ARTIFACTS/window_dump.xml" >/dev/null 2>&1 || true
  # A no-match grep exits 1; under `set -euo pipefail` that would kill
  # the script on the first poll iteration, before any fallback runs
  # (run 48424972855 died exactly there). `|| true` keeps the loop alive.
  NODE=$(grep -o '<node[^>]*text="signIn.title"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null | head -1 || true)
  [ -z "$NODE" ] && NODE=$(grep -o '<node[^>]*text="Welcome back"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null | head -1 || true)
  # With the preview session hook on (captures enabled) the app lands
  # on the tabs, not the sign-in scaffold, so the title node never
  # appears — the Home tab label is the boot proof instead.
  if [ -z "$NODE" ] && [ "${PREVIEW_CAPTURES_ENABLED:-}" = "true" ]; then
    NODE=$(grep -o '<node[^>]*text="Home"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null | head -1 || true)
  fi
  if [ -n "$NODE" ]; then
    case "$NODE" in
      *'bounds="[0,0][0,0]"'*) echo "first-screen node present but with zero bounds — still waiting" ;;
      *) echo "first-screen node found: $NODE"; TITLE_RC=0; break ;;
    esac
  fi
  sleep 2
done
# Record the gate evidence for the diagnostic comment, pass or
# fail: every on-screen text, the full title node, and the resumed
# activity (the app should be the focused window).
{
  grep -o 'text="[^"]*"' "$ARTIFACTS/window_dump.xml" 2>/dev/null | sort -u || true
  grep -o 'content-desc="[^"]*"' "$ARTIFACTS/window_dump.xml" 2>/dev/null | sort -u || true
  grep -o 'package="[^"]*"' "$ARTIFACTS/window_dump.xml" 2>/dev/null | sort -u || true
} > "$ARTIFACTS/visible-texts.txt" 2>/dev/null || true
{
  grep -o '<node[^>]*text="signIn.title"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null || true
  grep -o '<node[^>]*text="Welcome back"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null || true
  grep -o '<node[^>]*text="Home"[^>]*>' "$ARTIFACTS/window_dump.xml" 2>/dev/null | head -3 || true
  adb shell dumpsys activity activities 2>/dev/null | grep -i "ResumedActivity" || true
} > "$ARTIFACTS/title-node.txt" 2>/dev/null || true
if [ "$TITLE_RC" -ne 0 ]; then
  echo "smoke gate FAILED: no first-screen node (sign-in title, or Home when captures are enabled) with non-zero bounds in the hierarchy after ~80s" >&2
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
  echo "The capture set needs the preview-only session hook (approved in #788; the workflow sets EXPO_PUBLIC_PREVIEW_SESSION=1 for the APK build when captures are enabled)."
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
if [ "${TITLE_RC:-1}" -ne 0 ]; then
  exit 1
fi
exit "$CAPTURES_RC"
