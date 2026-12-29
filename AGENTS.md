# AGENTS.md

Guidance for AI agents working on Grocry. Read this first, then [DESIGN.md](DESIGN.md) for the reasoning behind the rules below and [STRUCTURE.md](STRUCTURE.md) for where things live.

## What this is

An offline-first, multi-user grocery list PWA. Clients keep an event log in IndexedDB and sync it over WebSocket with a single Node server that stores events in SQLite. State is always derived by a deterministic reducer. The spec lives in Orbit project **FP2612.01**, with items `GRCY-01` to `GRCY-31`. Cite the key when a change implements one.

## Stack

- pnpm workspaces monorepo, TypeScript (strict, ESM) everywhere.
- `packages/shared`: zod event schemas, HLC, reducer, seed catalogue, sync protocol types. No runtime dependencies besides zod.
- `apps/server`: Fastify, `@fastify/websocket`, `@fastify/static`, `better-sqlite3`. Bundled by esbuild into `dist/main.js`.
- `apps/web`: SvelteKit 3 (client-only SPA, `adapter-static`), Svelte 5 runes, Dexie, `@vite-pwa/sveltekit`.
- Vitest, ESLint (flat config), Prettier.

## Invariants (do not break)

1. **Events are immutable** and carry `{ id, type, listId, itemId, payload, ts, clientId }`. List-level events such as `list.history_cleared` have no `itemId`; emit them with `SyncClient.emitListEvent`. Never edit or delete stored events (temporary shares are deleted as a whole). Model changes as new event types.
2. **The reducer is deterministic.** Its output depends only on the set of events and the seed: it orders by `(ts, id)`, dedupes by `id` and resolves fields by last writer wins. Don't make it depend on arrival order, wall clock or randomness.
3. **Every event has a `listId`** (always `"default"`). Multiple lists are not planned, but the field stays because stored events use it. A temporary share is a separate event log, not another `listId`.
4. **Seed item IDs never change or get reused.** Events reference them. Seed items are not events. Edits and deletions are events that override them.
5. **Changing the event schema** must stay backwards compatible with events already stored in clients and servers. Add optional fields or new event types; never rename existing ones.
6. **No built-in auth.** The app runs behind the owner's reverse proxy. Only `/share/*` is public: nothing under it may read or write the main list, and everything a guest needs must be served from under it.
7. **No generated or third-party artwork.** Never create icons or images. Ask the owner to supply them. Approved exceptions: the app icon (concept I on cream in `design/icon-concepts.html`), exported to `apps/web/static/icons/` and `apps/web/static/favicon.png`, and unmodified OpenMoji black SVGs (CC BY-SA 4.0): item icons in `apps/web/static/item-icons/`, listed in `apps/web/src/lib/iconCatalogue.ts`, button icons in `apps/web/static/ui-icons/`, and connection status icons in `apps/web/src/lib/ui/status-icons/` (inlined, so they show offline). Keep the `LICENSE.txt` in each.
8. **Keyboardless first.** Adding items must never require typing. Touch targets are at least 44px.

## Conventions

- **Imports:** use `.js` extensions for relative imports in `shared` and `server`. In `web`, use `#lib/...` subpath imports with explicit extensions (`#lib/data/index.ts`); `$lib` is gone in SvelteKit 3.
- **SvelteKit 3:**
  - Config lives in `apps/web/vite.config.ts` inside `withPwa(...)`; there is no `svelte.config.js`.
  - `tsconfig.json` extends `$app/tsconfig`.
  - Navigation goes through `resolve()` from `$app/paths` (enforced by lint), and static files through `asset()`. Shares run below `/share/<id>`, so a path starting with `/` breaks them.
- **Svelte 5.63+:** use declaration tags `{const x = $derived(...)}`, not `{@const}`. Use class arrays or objects, not `class:`.
- **State:** components read the Svelte stores from `getGrocry()` (`#lib/data/index.ts`) and write only through `actions`. Never write to Dexie directly from UI code.
- **Validation:** all events pass `grocryEvent` (zod) on both client and server.
- **Errors:** actions return rejected promises; UI shows the message.
- **Style:** Prettier (single quotes, trailing commas, width 100) and en-GB spelling in UI text.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/).

## Workflow

Before handing work back, run and make sure these pass:

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm format:check
```

Run `pnpm build` too if you changed config, the PWA or the server. `pnpm test` covers unit tests in `shared`, server integration tests, and web data-layer tests against the real server.

Add or update tests with every behaviour change: reducer, protocol and sync changes need tests in the relevant package. Update `TODO.md` when you postpone something, and `README.md` when user-facing behaviour changes. If you change labels or flows used in the demo, update `scripts/demo/scenes.mjs` and check that `pnpm demo` still runs.

## Gotchas

- **TypeScript is pinned to 6.x**, because `typescript-eslint` doesn't support TS 7 yet.
- **Native builds:** pnpm only runs install scripts listed under `allowBuilds` in `pnpm-workspace.yaml` (`better-sqlite3`, `esbuild`). Add new native dependencies there.
- **Web tests:** they install `fake-indexeddb` globally (`src/test-setup.ts`), because Dexie's `liveQuery` only observes the global `indexedDB`. The SvelteKit plugin is skipped under Vitest.
- **PWA build:** the SvelteKit integration adds its own glob patterns, so don't add `globPatterns` (it duplicates entries) or `includeAssets` for files that may not exist (the build fails). `globStrict` is off because nothing is prerendered.
- **Docker deploy:** the server must not have workspace packages in `dependencies`, because Docker uses `pnpm deploy --legacy`. Shared code is bundled, so keep `@grocry/shared` in `devDependencies`.
