# Development

## Prerequisites

- Node.js 22 or later (developed on 26)
- pnpm 11 (`npm install -g pnpm@11`)
- Docker (optional, for the container image)

## Setup

```sh
pnpm install
```

pnpm only runs install scripts for packages listed under `allowBuilds` in `pnpm-workspace.yaml` (`better-sqlite3`, `esbuild`).

## Running locally

```sh
pnpm dev
```

Shared lists (`/share/<id>`) show the last web build, not your live edits, because only the server can set their base path. Run `pnpm build` first, and again to see changes there.

This starts:

- **server** on http://localhost:3000 (`tsx watch`, SQLite in `apps/server/data/`), and
- **web** on Vite's dev server (usually http://localhost:5173; it prints the URL), which proxies `/api`, `/ws` and `/healthz` to the server.

Use the Vite URL during development. Set `GROCRY_SERVER` to point the proxy elsewhere. The service worker is disabled in dev, so test offline behaviour with a production build:

```sh
pnpm build
cd apps/server && pnpm start   # serves ../web/build on :3000
```

## Scripts (root)

| Command             | What it does                                                                        |
| ------------------- | ----------------------------------------------------------------------------------- |
| `pnpm dev`          | Server and web dev servers in parallel                                              |
| `pnpm build`        | Build all packages (web → `apps/web/build`, server → `apps/server/dist`)            |
| `pnpm export`       | Save the newest release as a container archive (see [Docker](#exporting-a-release)) |
| `pnpm demo`         | Record the README demo (see [Demo recording](#demo-recording))                      |
| `pnpm test`         | All Vitest projects once                                                            |
| `pnpm test:watch`   | Vitest in watch mode                                                                |
| `pnpm lint`         | ESLint                                                                              |
| `pnpm typecheck`    | `tsc` (shared, server) and `svelte-check` (web)                                     |
| `pnpm format`       | Prettier write                                                                      |
| `pnpm format:check` | Prettier check                                                                      |

Run one package's tests with `pnpm exec vitest run --project @grocry/web` (or `@grocry/server`, `@grocry/shared`).

## Tests

- **`packages/shared`:** HLC, event schema, reducer (order independence, idempotency, last writer wins) and seed catalogue validity.
- **`apps/server/test`:** WebSocket and HTTP integration tests against an in-memory SQLite database, including two clients converging.
- **`apps/web/src/lib`:** sync client and stores tested against the real server (imported from `@grocry/server`), using `fake-indexeddb`.

### Manual checks before a release

1. **Live sync (GRCY-22):** `docker compose -f docker-compose.yml -f docker-compose.build.yml up --build`, open two browsers, and check a change in one appears in the other within about 1 s.
2. **Offline (GRCY-23):** in DevTools go offline, make changes and reload; the app must still start. Go back online and confirm the changes sync.
3. **Android (GRCY-24):** in Firefox Android, follow the install banner, check it stays away once dismissed, launch the installed app offline, and check the Screen on toggle keeps the screen awake.
4. **Shared lists:** create one from the phone, open its link without being logged in to the proxy, and check that changes sync and the rest of the site still asks for a login.
5. **Demo:** if the UI has changed, re-record it with `pnpm demo` and watch the result.

## Demo recording

```sh
pnpm exec playwright install chromium   # once, and after Playwright updates
pnpm demo                               # → docs/demo.avif
```

This builds the app and plays a fixed storyboard on two phones that sync through the real server, using temporary data. It needs [ffmpeg](https://ffmpeg.org/download.html) with `libsvtav1` on the PATH. Add `--no-build` to reuse the last build.

- **Change what happens:** edit `scripts/demo/scenes.mjs`. Elements are found by their accessible names, so a renamed button stops the recording with an error and the old file is kept.
- **Change the look:** edit `scripts/demo/stage.html` (backdrop, phone size, captions).
- **Change quality or file size:** adjust `CRF` in `scripts/demo/record.mjs`.

## Server configuration

| Variable     | Default (dev)  | Purpose                         |
| ------------ | -------------- | ------------------------------- |
| `PORT`       | `3000`         | HTTP port                       |
| `HOST`       | `0.0.0.0`      | Bind address                    |
| `DATA_DIR`   | `./data`       | Directory for `grocry.sqlite`   |
| `STATIC_DIR` | `../web/build` | Web build to serve (if present) |
| `LOG_LEVEL`  | `info`         | Pino log level                  |

## Docker

```sh
docker build -t ghcr.io/filcuk/grocry .
docker run --rm -p 3000:3000 -v grocry-data:/data ghcr.io/filcuk/grocry
```

Or use the example `docker-compose.yml`, with `docker-compose.build.yml` on top to build the image instead of pulling it:

```sh
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

- **Image:** multi-stage, based on `node:26-slim`. It runs as `node`, keeps its data in the `/data` volume and has a healthcheck on `/healthz`.
- **Packaging:** the server is copied out with production dependencies only, using `pnpm deploy --prod --legacy`.

### Exporting a release

For a server that can't pull from the registry:

```sh
git tag v0.1.0   # once per release
pnpm export      # → deployments/grocry-v0.1.0.tar.gz
```

`pnpm export` finds the highest `vX.Y.Z` git tag, builds the image from that tag's source (uncommitted and newer changes are left out) and saves it tagged as both `ghcr.io/filcuk/grocry:vX.Y.Z` and `ghcr.io/filcuk/grocry:latest`. Docker must be running. For a server with another architecture, set `DOCKER_DEFAULT_PLATFORM`, e.g. `linux/arm64`.

On the server, next to `docker-compose.yml`:

```sh
docker load -i grocry-v0.1.0.tar.gz
docker compose up -d
```

## CI/CD

GitHub Actions, in `.github/workflows/`:

- **`ci.yml`** runs on pull requests and pushes to `main`: lint, typecheck, tests, format check, build, and a Docker build that isn't published.
- **`release.yml`** runs the same checks for a `vX.Y.Z` tag, publishes the image and drafts a release.

### Publishing a release

1. Do the [manual checks](#manual-checks-before-a-release).
2. Merge the PR first, then tag `main` and push the tag. The workflow refuses tags made on a branch, because the release notes would miss the PR.

   ```sh
   git checkout main && git pull
   git tag v0.2.0
   git push origin v0.2.0
   ```

3. Wait for the **Release** workflow. It pushes `ghcr.io/filcuk/grocry:v0.2.0` for amd64 and arm64, and drafts a GitHub release with generated notes.
4. Edit the draft and publish it. This also moves the image's `latest` tag, unless it is a pre-release or not the latest release.

To build the image of an existing tag again, run `gh workflow run release.yml -f tag=v0.1.1`, or use **Run workflow** on the Actions page. An existing release is left as it is.

The versioned image can be pulled before the draft is published. GitHub creates the package as private the first time; make it public in its settings so that servers can pull it without logging in.
