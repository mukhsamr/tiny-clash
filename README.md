# Tiny Clash v3 — Tiny Duel Club

Cute Rock/Paper/Scissors with skills, solo and real-time private rooms. v3 adds five-character rooms, two-party rematches, optional accounts, profiles, match history and a global leaderboard.

## Architecture
- Worker Static Assets serve the generated frontend. Core UI, audio and SVG art are retained from v2.
- One SQLite-backed Durable Object per room, WebSocket Hibernation, authoritative game rules, isolated match IDs. Room code is a cryptographically random five-character code (32-character alphabet); an active collision is rejected. Rooms expire after 30 minutes of inactivity; one disconnect ends the room. Rematch requires both players to confirm; resets HP, energy, rounds, skills, streaks and statistics without changing room code.
- D1 stores users, hashed session tokens and completed online matches. Indexed history uses keyset pagination (20 per request), indexed leaderboard reads top 100. D1 is accessed at authentication, room admission, profile and finished matches, not on each combat turn. Both registered players: ranked (3 points per win, 0 per loss; ordered by points, wins, username). Registered vs guest: casual history and personal stats, no leaderboard points. Guest vs guest: not persisted. Solo remains offline and local; forfeits/disconnects do not count. No anti-boosting or public matchmaking yet.
- SQLite outbox in the room is written atomically with match state; D1 insert is idempotent via unique match ID and SQL trigger updates stats only on first insert. Durable Object alarm retries failed persistence every 30 seconds. Cached public leaderboard is approximately 30 seconds stale per Cloudflare location.
- Web Crypto password hashing (PBKDF2-SHA256 100,000 iterations + unique salt + server-side HMAC pepper). Use a stable high-entropy secret. HttpOnly SameSite=Lax cookies (Secure in HTTPS), hashed tokens, 30-day expiry, logout revocation, daily expiry cleanup, same-origin checks, native approximate per-location Rate Limiting bindings, WebSocket message throttling. New accounts use email, username, and password. Existing accounts can still sign in by username. Password recovery is pending Cloudflare Email Sending. Email verification and account deletion are pending. No secret should be committed. Password hashing CPU cost needs production benchmarking; Workers Paid may be needed if auth exceeds Free CPU limits. Do not weaken password hashing to fit Free.

## First-time setup (including upgrade from v2)
Requires Bun, Wrangler 4.36+ and a Cloudflare account. No VPS, containers or external database.

```sh
bun install
bunx wrangler login
bunx wrangler d1 create tiny-clash-db
```

Copy the returned database UUID into `wrangler.jsonc` (replace the all-zero `database_id`). If the command automatically adds a binding, keep only one binding named `DB` and retain `migrations_dir`. Commit the database UUID, not secrets. Keep the original Worker name and Durable Object migration `v1` when updating v2; the DO schema adds the outbox table automatically. Active v2 rooms are not compatible with v3 and will be closed. Rate limit namespace IDs in config must be unique within your Cloudflare account; change them if already used.

Local development:

```sh
cp .dev.vars.example .dev.vars
# Generate a random pepper (copy output into .dev.vars; keep it private)
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
bunx wrangler d1 migrations apply DB --local
bun run dev
```

Use two separate browser profiles/private windows to play with two registered accounts (cookies are shared across regular tabs on one origin). Guest mode requires no login. The standalone `tiny-clash.html` only supports offline solo; all online features need the Worker.

Production:

```sh
bunx wrangler d1 migrations apply DB --remote
bunx wrangler secret put AUTH_PEPPER
bun run deploy
```

Enter a strong, randomly generated secret in Wrangler's prompt; use the same secret on all subsequent deployments. Changing it invalidates existing password hashes. Do not upload it to GitHub. On first deploy, if Wrangler cannot set a secret before the Worker exists, deploy the Worker then run `wrangler secret put AUTH_PEPPER` before accepting account registrations. Account endpoints fail closed if the secret is missing. Guest play remains available. For Cloudflare Workers Builds / Git integration: set production branch `main`, build command `bun run build`, deploy command `bunx wrangler deploy`. Provision D1, apply migrations and set the production secret before enabling account signup. No server container is needed. Keep `.dev.vars` out of Git.

## Files
- `src/lib/engine.js` shared battle rules; `game.js`, `game.css`, `game-markup.html` browser UI.
- `worker/index.js` router, DO lifecycle, outbox, scheduled session cleanup; `worker/room.js` match protocol; `worker/accounts.js` account and ranking API.
- `migrations/0001_accounts.sql` tables, indexes, idempotent statistics trigger.
- `scripts/build.mjs` generates `public/index.html` and `tiny-clash.html` (ignored by Git).
- `src/routes/+page.svelte` optional existing SvelteKit 5 integration. Production uses the v2 static HTML build; SvelteKit dev alone does not run the Worker APIs.

## Android debug build

Use the Android SDK and the JDK bundled with Android Studio. With `JAVA_HOME` and `ANDROID_HOME` set, run from PowerShell:

```powershell
bun install
$env:TINY_CLASH_API_ORIGIN = 'https://tiny-clash.mukhsamr.workers.dev'
bun run android:sync
Push-Location android
.\gradlew.bat assembleDebug
Pop-Location
```

The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`. The Android project packages the same generated HTML as the Cloudflare Worker. Set `TINY_CLASH_API_ORIGIN` to the deployed Worker’s HTTPS origin to enable online play. The Worker recognizes the app origin `https://tiny-clash.localhost` and uses a separate HttpOnly cookie for the Android session.

### Android push notifications

Register `id.amrullah.tinyclash` in Firebase and place its `google-services.json` in `android/app/` before running `npm run android:sync` and rebuilding. Enable FCM HTTP v1 in that Firebase project and set the JSON credentials of a service account with FCM send permission as the Worker secret `FCM_SERVICE_ACCOUNT`. Apply migration `0010_android_push.sql` before deploying the Worker. Signed-in players can grant Android notification permission to receive new followers and duel invitations.

### Mandatory Android updates

Deploy the Worker with `GET /api/android-update` before distributing an APK with the update checker. Android checks when the player opens Play Online, Play with a friend, Tournament, or Account. Those features require a successful version check. Solo battle starts immediately and works offline. The native update checker uses `TINY_CLASH_API_ORIGIN` or defaults to the production Worker shown above.

For each mandatory release, increase the APK's `versionCode` in `android/app/build.gradle` and publish a signed APK at a publicly reachable HTTPS URL. Use the same application ID and signing key as the APK already distributed. Once the download is available, set both Worker variables:

- `ANDROID_UPDATE_VERSION_CODE` is the published APK's version code.
- `ANDROID_UPDATE_URL` is the HTTPS download URL for that APK.

Leave both variables unset when no update is required. When the installed version is lower, **Update now** opens the download in the browser. Android handles the installation, and the app checks the newly installed version on launch. APKs built before the update checker must receive the first update through the existing distribution channel.

## Tests
`bun run test` / `npm test` (Node 22+ for `node:sqlite`) checks game rules, rematch, password hashing, auth/session behavior, real SQLite schema, idempotent statistics, rankings and keyset pagination. The tests use Node SQLite with a D1-shaped adapter, not a live D1 binding. `bun run build` generates the deployable HTML. Cloudflare live deployment, Wrangler integration, load testing and SvelteKit compilation have not been verified in this environment. Rate limiting is approximate; public competitive deployment needs stronger anti-boosting/account-abuse controls. Fredoka and Nunito are bundled locally as Latin variable WOFF2 fonts. Their SIL Open Font Licenses are in `public/fonts`.
