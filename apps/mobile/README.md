# Avuny Books — Mobile

Main mobile app for Avuny Books. Expo SDK 54, React Native 0.81, React 19.1, TypeScript, Expo Router 6.

Scaffold only. The app bundles (`expo export --platform android`
verified 2026-12-07 on dev `e61b3bb7`, 3.84 MB Hermes bundle), but it
has not yet been run on an emulator from this repo state — see the
emulator section. Do not ship it as-is.

## What it is

The mobile counterpart to `apps/web`. Same contracts, same API, same
i18n — different rendering: Expo Router instead of TanStack Router,
React Native primitives instead of the web shadcn UI, Drizzle ORM over
SQLite on the device instead of a browser cache.

Offline-first by design: the phone reads and writes local SQLite,
writes go in a durable outbox, and the server settles them when the
phone is online. See `docs/modules/mobile/OFFLINE-SYNC-PLAN.md`.

## Requirements

Run the preflight first — it checks every item below and names the fix
for whichever one is missing (issue #954):

```bash
node apps/mobile/scripts/doctor.mjs            # from the repo root, before pnpm install
pnpm --filter @avuny/books-mobile doctor        # after pnpm install
```

- Node >= 20.19, pnpm 11.25 (repo root `packageManager` field).
- Watchman (recommended): Metro uses it to watch files; without it Metro
  falls back to the node crawler, which hits the inotify limit below.
- Linux: `fs.inotify.max_user_watches` >= 524288. Metro watches the
  whole monorepo (`metro.config.js` sets `watchFolders` to the repo
  root), so the usual default (8192) is exhausted and the watchman
  crawl fails — then the node crawler fails the same way. The repo
  ships a `.watchmanconfig` at the root that keeps Watchman out of
  `node_modules` and build output, but the limit raise is still required.
- A development build — Expo Go does not support the native PowerSync /
  SQLite adapters (see below).
- For the Android emulator route: Java 17, the Android SDK with the
  emulator and `system-images;android-34;default;x86_64`, and a `pixel_7`
  AVD. On Linux the emulator also needs KVM (`/dev/kvm` readable and
  writable by your user).
- `EXPO_PUBLIC_API_URL` set to the API base URL (see `.env.example`).
  `EXPO_PUBLIC_POWERSYNC_URL` empty means fallback sync only
  (expo-sqlite + hand-written outbox).

## Getting started (no phone needed)

```bash
node apps/mobile/scripts/doctor.mjs   # fix whatever it names, then re-run
pnpm install --frozen-lockfile        # from the repo root
pnpm --filter "@avuny/books-mobile^..." build   # workspace packages resolve from dist/
cp apps/mobile/.env.example apps/mobile/.env    # then set EXPO_PUBLIC_API_URL (below)
```

Start the API first — it is a separate process (see
`apps/server/README.md`): `wrangler dev` on port 8787, or the Node
server on port 4000. Then point the app at it. From an Android
emulator the host loopback is `10.0.2.2`, not `localhost`:

| Server                                | Emulator URL               | Web / host URL              |
| ------------------------------------- | -------------------------- | --------------------------- |
| Node server (`PORT` defaults to 4000) | `http://10.0.2.2:4000/api` | `http://localhost:4000/api` |
| Wrangler dev (port 8787)              | `http://10.0.2.2:8787/api` | `http://localhost:8787/api` |

The `/api` prefix is required: the server mounts every route under
`/api` (`apps/mobile/src/api/client.ts`), and a URL without it gets
404s on every call.

### Run on an Android emulator

This is the no-phone route (issue #954). It uses the same emulator the
CI preview job pins (PR #893): AOSP `default`, API 34, x86_64, `pixel_7`.

```bash
# 1. Install the SDK packages (Android Studio, or the command-line tools):
sdkmanager "platform-tools" "emulator" "system-images;android-34;default;x86_64"

# 2. Create the AVD once:
avdmanager create avd -n avuny -k "system-images;android-34;default;x86_64" --device "pixel_7"

# 3. Start it (in its own terminal; leave it running):
emulator -avd avuny

# 4. Check it is visible, then build + install the dev client:
adb devices
pnpm --filter @avuny/books-mobile android   # expo run:android — prebuilds, builds, installs

# 5. Start Metro in another terminal:
pnpm --filter @avuny/books-mobile dev       # expo start --dev-client
```

`pnpm android` runs the doctor first (Android checks included);
`pnpm dev` runs the doctor with `--no-android` (Metro checks only).
What success looks like: the app opens on the emulator to the sign-in
screen. Auth is still a scaffold (`useSession()` returns null), so
sign-in itself is not wired yet — the emulator run proves the app
builds, installs and renders; the signed-in capture set is a separate
step (see `docs/emulator-preview.md` once PR #893 merges).

### Run on a physical device

The alternative when no emulator is available: connect the phone over
USB (USB debugging on), check `adb devices` lists it, then run the
same `pnpm android`. The API URL must be your machine's LAN IP, not
`localhost` and not `10.0.2.2`, e.g. `http://192.168.1.10:4000/api`.

### Run on an iOS simulator

macOS with Xcode only. `pnpm --filter @avuny/books-mobile ios`
(`expo run:ios`). There is no iOS route on Linux or Windows.

### Web fallback

Does not work on current dev: `npx expo start --web` fails because
`react-native-web` is not installed, so the dev server cannot render
the static shell (the same failure #954 reports). Adding it is a
follow-up, not this change — it needs the dependency plus a lockfile
update, and the emulator route above is the supported no-phone path.
Do not treat the web fallback as a substitute for the native dev
build.

## Commands

| Command                     | What it does                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm doctor`               | Run the preflight checks (issue #954)                                                    |
| `pnpm dev`                  | Run the doctor (Metro checks), then start Expo dev client                                |
| `pnpm android` / `pnpm ios` | Run the doctor, then build + install the dev client on the emulator / device / simulator |
| `pnpm typecheck`            | `tsc --noEmit`                                                                           |
| `pnpm lint`                 | ESLint                                                                                   |
| `pnpm test`                 | Vitest                                                                                   |
| `pnpm openapi:generate`     | Regenerate the API client from the server OpenAPI spec                                   |

## Troubleshooting

### Watchman: "No space left on device" / `ENOSPC`

Metro/Watchman runs out of file watchers on Linux when the inotify
limit is too low. The failure looks like this: the watchman crawl
fails and retries with the node crawler, watchman then reports a
non-recoverable error because `fs.inotify.max_user_watches` is
exhausted, and the node crawler fails the same way. Run the doctor
first — it catches this before Metro starts:

```bash
node apps/mobile/scripts/doctor.mjs
```

Raise `fs.inotify.max_user_watches` (524288 is the value Watchman
recommends) and restart the dev server:

```bash
echo fs.inotify.max_user_watches=524288 | sudo tee -a /etc/sysctl.conf
sudo sysctl -p
```

Two things reduce the pressure but do not replace the raise: the repo
root `.watchmanconfig` keeps Watchman out of `node_modules` and build
output, and installing Watchman (`brew install watchman` on macOS,
`sudo apt install watchman` on Linux) keeps Metro off the node
crawler. Without Watchman installed, Metro watches with the node
crawler and the limit above matters twice as much.

### "No development build installed" / the app does not open

Expo reporting that no development build for `com.avuny.books` is
installed means Metro is running but the native app is not on the
target. Build and install it first, then start Metro:

```bash
pnpm --filter @avuny/books-mobile android   # builds + installs the dev client
pnpm --filter @avuny/books-mobile dev       # then start Metro
```

After a native dependency change, rebuild the dev client
(`npx expo prebuild --clean` in `apps/mobile`, then `pnpm android`
again) — Metro alone cannot pick up native changes.

### API calls 404, or the emulator cannot reach the server

- A URL without the `/api` prefix gets 404s on every call
  (`apps/mobile/src/api/client.ts`). Copy `.env.example` to `.env`
  and keep the `/api` suffix.
- `localhost` on an Android emulator is the emulator itself. Use
  `10.0.2.2` for a server running on your machine (see the table in
  "Getting started"). On a physical device, use your machine's LAN IP.

### A development build is required

Plain `npx expo start` (the `dev:go` script) opens the app in Expo Go,
which is not enough for this app. Use the dev client instead:

```bash
pnpm dev              # expo start --dev-client
pnpm android          # expo run:android — builds and installs the dev client
pnpm ios              # expo run:ios
```

### Expo Go is not supported

Expo Go does not include the native PowerSync / SQLite adapters this
app needs (`expo-sqlite` with SQLCipher and `expo-secure-store` in
`app.json`), so the app cannot run in Expo Go. Use a development
build (above).

## Structure

- `src/app/` — Expo Router file routes, mirroring `apps/web/src/routes/`
- `src/features/<name>-module/` — one feature per domain, mirroring web features
- `src/api/` — online API client + sync surface (scaffold only until the server lands it)
- `src/lib/db/` — Drizzle ORM over expo-sqlite / op-sqlite + outbox
- `src/lib/sync/` — PowerSync (read sync) + idempotent mutation drain
- `src/lib/auth/` — session, SecureStore
- `src/providers/`, `src/i18n/`, `src/theme/` — shared providers, locales, tokens

## Shared code

Shared verbatim: `@avuny/contracts` (Zod schemas, types, locales),
`@avuny/zod`, `@avuny/i18n`, `@avuny/utils` (`Result`).

Adapted: UI (`packages/ui` is web shadcn — mobile uses React Native
primitives + semantic tokens, Uniwind is the styling route (Tailwind v4, CSS-first),
router (TanStack Router -> Expo Router), forms (same schemas, same
react-hook-form).

Mobile-only: Drizzle ORM over SQLite / PowerSync, SecureStore, NetInfo, background sync.

## Status

- Scaffold: routes, four example features, API client shape, outbox,
  PowerSync setup, checkpoint and conflict types.
- Not done: real screens, generated API client, PowerSync Sync Streams,
  server sync APIs, SQLCipher wiring, EAS builds, tests.
- See `docs/modules/mobile/SPEC.md` and `IMPLEMENTATION-PLAN.md`.
