# Tiny Clash v2 — Small heroes. Big battles.

## Play offline
Open `tiny-clash.html` directly in a browser, and choose Solo battle. The game and Web Audio sound synthesis run locally. Fredoka and Nunito are fetched from Google Fonts when available; the UI falls back to system fonts without internet. The volume toggle is saved in LocalStorage. Sounds begin after a user interaction, per browser autoplay policies.

## Deploy on Cloudflare Workers
Requirements: Node.js 22+ or Bun, a Cloudflare account, and an authenticated Wrangler CLI.

```sh
bun install
bunx wrangler login
bun run dev
```

Open the local URL printed by Wrangler in two browsers/tabs, create a room in one, and enter its code in the other.

```sh
bun run deploy
```

Wrangler deploys the prebuilt static HTML assets plus the Worker and SQLite-backed GameRoom Durable Object. No database binding or container is necessary. A Workers Free plan supports SQLite-backed Durable Objects within its limits. `wrangler.jsonc` configures the migration and WebSocket route. Choose a custom domain in Workers & Pages if desired. The frontend and WebSocket must use the same origin.

## Multiplayer
- Play with a friend → Create room → share the eight-character room code.
- Second player: Play with a friend → enter the code → Join room.
- Each round is server-authoritative. The Worker sends only a ready flag until both moves are committed. Foresight can be activated only after a rival commits and must be used once revealed. Both players retain all eight skills.
- HP, energy, trap, combo, sudden death, damage and match stats use the shared engine. Duplicate, stale and invalid moves are rejected.
- One Durable Object per room, SQLite storage, WebSocket hibernation. Inactive rooms expire after 30 minutes. Rooms end on disconnect; reconnect, public matchmaking, accounts and rematch are not included. Create a new room for a new online duel.
- Private invitation code, not account authentication. Public large-scale deployments would need additional abuse prevention/rate limiting.

## Source layout
- `src/lib/engine.js` — shared combat rules.
- `src/lib/game.js`, `game.css`, `game-markup.html` — browser UI, sound, WebSocket client.
- `worker/index.js` — Worker routing + Durable Object lifecycle.
- `worker/room.js` — testable room protocol.
- `scripts/build.mjs` — builds standalone HTML and `public/index.html` for Workers static assets.
- `src/routes/+page.svelte` — optional SvelteKit integration retained from v1. `bun run dev:svelte` and `bun run build:svelte` are separate commands; the SvelteKit dev server alone does not provide the multiplayer endpoint. Main deployment uses the static HTML build to avoid adapter conflicts.

## Tests
`bun run test` (or `npm test`) runs five Node test cases covering secret moves, mirrored damage, stale/duplicate/invalid moves, energy, foresight and shield/trap. Browser solo flow tested using Chromium with inline HTML. Google Fonts were blocked in the test environment, so actual font rendering and sound playback by ear have not been verified. Live Durable Object/WebSocket deployment and SvelteKit build were not tested; Wrangler credentials and runtime were unavailable.
