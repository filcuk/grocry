# Structure

```
grocry/
├── packages/
│   └── shared/                 # Code used by both client and server (no I/O)
│       └── src/
│           ├── events.ts       # zod event schemas, DEFAULT_LIST_ID
│           ├── hlc.ts          # Hybrid logical clock
│           ├── reducer.ts      # Deterministic reducer and selectors
│           ├── catalogue.ts    # Typed access to the seed catalogue
│           ├── seed.json       # UK seed catalogue (stable IDs)
│           ├── protocol.ts     # WebSocket messages and HTTP page types
│           └── *.test.ts
├── apps/
│   ├── server/                 # Node sync server
│   │   ├── src/
│   │   │   ├── app.ts          # Fastify app: /healthz, /api/events, /ws, static files
│   │   │   ├── hub.ts          # WebSocket sync for the clients of one event log
│   │   │   ├── shares.ts       # Temporary shares: /api/shares (private), /share/<id>/ (public)
│   │   │   ├── sharePages.ts   # The web app for guests, below /share/<id>/
│   │   │   ├── db.ts           # SQLite event and share stores
│   │   │   ├── config.ts       # Environment config
│   │   │   └── main.ts         # Entry point, graceful shutdown
│   │   ├── scripts/build.mjs   # esbuild bundle → dist/main.js
│   │   └── test/               # Integration tests
│   └── web/                    # SvelteKit PWA
│       ├── vite.config.ts      # SvelteKit, PWA and dev proxy config
│       ├── static/             # Copied as-is (app icons in icons/, OpenMoji icons in item-icons/ and ui-icons/)
│       └── src/
│           ├── app.html, app.css, app.d.ts
│           ├── lib/
│           │   ├── data/       # Dexie DB, sync client, stores, actions, app singleton
│           │   ├── ui/         # Shared components (BottomBar, Dialog, ItemForm, ColorPicker, IconPicker, ItemTile, …) and status-icons/ (OpenMoji, inlined so they show offline)
│           │   ├── duplicate.ts # Prefills a new item from an existing one
│           │   ├── iconCatalogue.ts, iconSuggest.ts # Bundled icons and name matching
│           │   ├── install.ts, installPrompt.svelte.ts # Offer to install the app on mobile
│           │   ├── itemIcons.ts # Default icons for seed items
│           │   ├── palette.ts  # Colours offered by the picker
│           │   ├── share.ts    # Whether this is a share, from the base path
│           │   ├── shares.ts   # Creates, lists and deletes shares
│           │   ├── stage.ts    # Where screens are, for the slide between them
│           │   ├── recentChecks.ts # Keeps checked-off rows visible for undo
│           │   ├── view.ts     # Pure helpers deriving UI data from state
│           │   └── wakeLock.svelte.ts
│           └── routes/
│               ├── +page.svelte                 # Shopping list
│               ├── shares/                      # Create and manage shared lists
│               ├── add/…/[category]/[sub]/      # Drill-down add screens
│               └── items/new, items/[id]/       # Create and edit items
├── .github/workflows/          # CI checks, and publishing a release from a version tag
├── design/icon-concepts.html    # App icon concepts and the source of the exported icons
├── docs/demo.avif              # Demo shown in the README, made by `pnpm demo`
├── scripts/demo/               # `pnpm demo`: storyboard (scenes.mjs), recorder and backdrop
├── scripts/export-image.mjs    # `pnpm export`: release image → deployments/ (git-ignored)
├── Dockerfile, docker-compose.yml, docker-compose.build.yml (build from source), docker-compose.traefik.yml (proxy example), .dockerignore
├── eslint.config.js, .prettierrc.json, tsconfig.base.json, vitest.config.ts
└── AGENTS.md, README.md, DESIGN.md, DEVELOPMENT.md, STRUCTURE.md, TODO.md
```

## Why this layout

- **`packages/shared` holds the contract.** Event schemas, the reducer and protocol types live in one place, so client and server can't drift apart. It is pure TypeScript with no I/O, which makes it easy to test.
- **`apps/server` is a thin relay.** It validates, stores and broadcasts events but never interprets them. All domain logic lives in `shared`.
- **`apps/web/src/lib/data` keeps storage and sync separate from the UI.** Components use `getGrocry()` for stores and actions and never touch Dexie or sockets directly.
- **Routes mirror the add flow:** `/add` → `/add/[category]` → `/add/[category]/[sub]`, so the breadcrumb follows the URL.
- **Imports:** the web app imports the server only in tests (`@grocry/server/app`, `@grocry/server/db`), so it can test sync against the real server.
