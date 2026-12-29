# Design

Decisions that shape Grocry and should be respected when contributing. Spec keys (`GRCY-xx`) refer to Orbit project FP2612.01.

## Data model: an event log (GRCY-03, 04, 11)

All state changes are immutable events. They are validated by zod schemas in `packages/shared/src/events.ts`:

```ts
{ id: uuid, type, listId, itemId, payload, ts: HLC, clientId }
```

Item events are `item.created`, `item.updated`, `item.deleted`, `item.restored`, `item.purged`, `list.item_added`, `list.item_checked` and `list.item_removed`. `list.history_cleared` is a list-level event and has no `itemId`.

**Why a custom log rather than a CRDT library:** the domain is small, and the log doubles as usage history for future suggestions. It also keeps the server a dumb, append-only relay. Merging is a set union of events.

**The reducer** (`packages/shared/src/reducer.ts`) folds events sorted by `(ts, id)` over the seed catalogue. Because order is total and deterministic, every device that has the same set of events computes identical state.

- **Item fields:** last writer wins, field by field. Concurrent edits to different fields of the same item both survive.
- **List membership:** last writer wins between add and check/remove. A check takes the item off the list but leaves it in the catalogue (GRCY-10).
- **Completed items:** a check that takes an item off the list records its check-off time. Re-adding the item clears that record, and an item removed without checking never gets one. `list.history_cleared` empties the completed view up to its own timestamp, so a later check-off from an offline device still counts after it, and an earlier one doesn't. The events themselves stay in the log (GRCY-11).
- **Completion history:** the log is the record of what was completed, when and on which device, for future suggestions (GRCY-26). Counts are derived from `list.item_checked` events rather than stored. Leave out check-offs that were undone: those followed by a `list.item_added` for the same item within the undo time (`UNDO_MS`, 3 seconds; it was 5 in earlier versions).
- **Deleted items:** `item.deleted` hides an item but keeps it restorable; `item.restored` brings it back with its details, and back onto the list if it was there. `item.purged` ("delete forever") also hides it from the deleted items. The latest of these wins. Purging hides rather than erases: the events stay in the log.
- **Re-adding:** adding an item that is already on the list keeps its original `addedAt`.
- **Unknown items:** updates to unknown items are ignored, and deleted items are hidden from the list.

Every event carries `listId`, which is always `"default"` (GRCY-06). It was meant for multiple lists (GRCY-25), which were dropped to keep the app simple and grocery-focused. The field stays because stored events use it.

## Clock: hybrid logical clock

Timestamps are HLC strings, `<wall ms, 15 digits>:<counter, 4 hex>:<clientId>`. Their fixed width makes string comparison equal causal order. A client observes every remote timestamp it receives, so its later edits always sort after what it has seen, even when device clocks are skewed. The clock is persisted, so it never goes backwards across reloads.

## Catalogue (GRCY-07, 08)

The catalogue has three fixed levels: Category > Subcategory > Item. The UK seed (`seed.json`) is static and versioned. Its IDs are slugs such as `bakery.pastry.danish` and **never change**. A seed item's `path` comes from where it sits in the tree.

Seed items are not events, which keeps the log small. Edits and deletions are ordinary events that override them. Custom items get `custom.<uuid>` IDs.

**One-off items** are typed in for a single shop. They are ordinary `item.created` events with the reserved path `["one-off", "one-off"]`, so older clients and servers accept them. That path is not a category, which keeps them out of the category screens; search skips them explicitly. They can be put back on the list from the completed view.

## Sync (GRCY-02, 05)

- **Client writes:** every local change is written to `events` and `outbox` in one IndexedDB transaction, then pushed over `/ws`. It stays in the outbox until the server acks it, so offline changes survive reloads (GRCY-01).
- **Server:** stores events with `INSERT OR IGNORE`, assigns a monotonic `seq` and broadcasts newly stored events to every client, the sender included. It never interprets events beyond validating them.
- **Connecting:** a client opens the socket first, then catches up with `GET /api/events?since=<lastSeq>`. Doing it in that order means nothing is missed, and any overlap is harmless because merging is idempotent.
- **`lastSeq`:** only advances over contiguous seqs. A gap in broadcasts triggers a catch-up, so a dropped connection can never skip events.
- **Rejected events:** dropped locally as well, so devices don't diverge.
- **Reconnects:** jittered exponential backoff (1 s up to 10 s), plus an immediate retry when the browser comes back online or the tab becomes visible. That retry replaces an attempt still in progress, which may hang if it started without a network. Only these retries and the first attempt show as connecting; background retries stay offline, so the icon doesn't flicker.
- **Lost connections:** a dead network often leaves the socket open, so the client pings every 15 s and drops the connection if nothing comes back within 5 s. It also drops it at once on the browser's `offline` event. Retries continue while offline, because a server on the local network may still be reachable.

Phase 1 trades efficiency for simplicity. The client re-reduces the whole log on every change, and the server keeps every event forever. Snapshots and compaction are deferred to GRCY-29.

## Security (GRCY-15)

There is no authentication or user model. Grocry trusts whoever can reach it and must sit behind an authenticating reverse proxy. `clientId` identifies a device, not a person. The server validates every event's shape but not intent.

### Temporary shares

A share is an empty list with the base seed, for people without a login. Whoever has the link can use it fully, until it expires or is deleted.

- **Separate event logs:** each share has its own log in `share_events`, with seqs counting from 1. The main log goes to every client and accepts any write, so a share can't be a `listId` in it without exposing everything. Shares speak the same sync protocol under `/share/<id>/`, and the main log never contains their events.
- **Paths decide access:** the proxy lets `/share/*` through without a login. Managing shares is under `/api/shares`, which stays protected.
- **Same app:** guests get the normal web build. SvelteKit reads its base path from the page, so the server sends `index.html` with the base set to `/share/<id>` (`sharePages.ts`), and everything loads from below it. There is no service worker or install offer, so opening a share needs a connection, but an open one keeps working without.
- **Managing them:** the screen is behind a plain link below the list, out of the way while shopping, with the number of active ones. It talks to the server directly and needs a connection, because a link only works once the server knows it. The link goes to the device's share sheet, or to the clipboard where there is none.
- **On the guest's device:** each share has its own IndexedDB database. It is deleted when the app learns that the share is gone, so a copy stays behind if the link is never opened again.
- **The link is the secret:** a random UUID. Unknown, expired and deleted shares all answer 404.
- **Permanent removal:** a share stops working the moment it expires, and is deleted within a minute (`secure_delete`, then the write-ahead log is truncated). Backups are up to the owner.
- **Limits:** guests are untrusted, so shares have caps on their number, events, event size, connections and message rate (`SHARE_LIMITS`). Limiting requests per address is left to the proxy, which knows the real one.

## Frontend (GRCY-12, 13, 14, 18)

- **Rendering:** a client-only SPA (`ssr = false`) that boots entirely from IndexedDB. The service worker precaches the app shell, and every page the browser loads falls back to it, except `/api`, `/ws` and `/healthz`. The worker takes over on the first visit, and the root layout loads the code of every screen at startup, so no screen depends on the network later.
- **Updates:** the service worker uses **prompt** mode. A new version waits for the user to tap Reload, so the app never reloads itself while you are mid-shop.
- **Touch-first:** large rows and tiles, touch targets of at least 44px, and adding items without typing. Typing is only needed in the item form and for one-off items.
- **Button bar:** every list and add screen has the same bar at the bottom (`BottomBar.svelte`), so you can move between List, Add and Completed directly. Buttons are icon-only below 480px and always have an accessible name. The item form has no bar, so a stray tap can't discard edits.
- **Confirmations:** destructive actions ask first in the app's own `Dialog.svelte` (a native modal `<dialog>`), never with the browser's `confirm()`. Cancel is always offered and gets the initial focus.
- **Screens as a stage:** screens have fixed places (`stage.ts`), and moving between them slides in that direction. The list is the front, Completed is to its right (where checked items go), and the catalogue is to its left, with the item form further out. The catalogue's levels share one place: between them the header, breadcrumb and button bar stay put, and only the contents move, up when going a level deeper and down when going back. The stage is round: Completed and the catalogue are also next to each other, so moving between them never crosses the list. It takes 250 ms and never holds up taps: the new screen is live while it moves, and only a copy of the old one slides away. (The View Transitions API can't do that.) The header and button bar stay put, and reduced motion turns it off. A new route needs a place in `stage.ts`.
- **Undo check-off (GRCY-30):** the check-off event is saved and synced at once, but the list screen keeps the ticked row in place for 3 seconds, with a bar filling up to show the time left. The bar, tick and strikethrough are CSS transitions, so an undo plays them backwards. Undo is a normal `list.item_added` event. The delay is local to that screen, so other devices see the item leave straight away. Rows leaving the list slide out to the right, and rows restored from Completed slide out to the left, unless the device asks for reduced motion. An undone item keeps its position until the screen is reopened, then sorts as newly added.
- **List order:** items are grouped by category in catalogue order, oldest first within each group. Ordering to match a shop's aisles is GRCY-31.
- **No generated artwork:** artwork is supplied or approved by the owner. The app icon is a croissant shaped like a G with a price tag as its crossbar, drawn at the owner's request; it is concept I on cream in [design/icon-concepts.html](design/icon-concepts.html), which also keeps the rejected concepts. The favicon uses the simplified drawing with a transparent background and no string, because the string blurs the G at 32px and below. Item and button icons are unmodified OpenMoji outlines (CC BY-SA 4.0), bundled so they work offline. Similar items share an icon, and items without a good match have none, because a misleading icon is worse than text alone. Seed defaults live in the web app (`itemIcons.ts`), not in the seed.
- **Choosing icons:** `item.created` and `item.updated` take an optional `icon` (an OpenMoji code, or empty for none). An icon the client doesn't have is simply not shown. Suggestions (`iconSuggest.ts`) match the item's name against icon names, keywords and seed titles. The last words of a name say what it is, so only a match there is applied automatically: "Apple juice" gets the carton, while "Tomato ketchup" only suggests the tomato.
- **Colour as a memory aid:** every tile is lightly tinted. Seed items carry one or two `colors` (two make a gradient, e.g. eggs are white to yellow), and categories carry a `color` that items without their own fall back to. Users can change an item's colours: `item.created` and `item.updated` take an optional `colors` list (0 to 2 hex values, empty meaning the category colour). The picker offers a fixed palette (`apps/web/src/lib/palette.ts`) that includes every seed colour. Tiles in a grid are all the same size, so positions can be learned.
- **Install offer:** a banner on the list screen, on mobile only, until it is used or dismissed (remembered per device in `localStorage`). Chromium opens its own dialog from `beforeinstallprompt`; Firefox and iOS have no install API, so the banner gives directions. Afterwards the empty list keeps an **Install app** button, so the offer never takes up space mid-shop. It needs HTTPS, because without a service worker the installed app wouldn't work offline.
- **Screen on:** uses the Screen Wake Lock API, re-acquired on `visibilitychange`. The preference is remembered per device in `localStorage`.

## Deployment (GRCY-16)

Grocry ships as one container. The Node server serves the static web build alongside `/api` and `/ws` on port 3000, and SQLite (WAL mode) lives in the `/data` volume. The server and `@grocry/shared` are bundled into one file, so the runtime image holds only production npm dependencies.
