# TODO

## Waiting on the owner

- [x] Supply app icons and favicon (GRCY-18).
- [ ] Run the manual checks in [DEVELOPMENT.md](DEVELOPMENT.md#manual-checks-before-a-release): live sync (GRCY-22), offline boot and resync (GRCY-23), Firefox Android install and wake lock (GRCY-24).
- [ ] Review the seed catalogue (`packages/shared/src/seed.json`) before real use. IDs are frozen once events reference them.

## Phase 2 (deferred in spec)

- ~~GRCY-25 Multiple lists~~: dropped, to keep the app simple and grocery-focused.
- [ ] GRCY-26 Suggestions based on add and check history in the event log. Every check-off is already kept with its time; see "Completion history" in [DESIGN.md](DESIGN.md).
- [x] GRCY-27 Search and quick add: search box on the add screen, plus "Create …" from a search.
- [ ] GRCY-28 Quantities and notes per list entry. The `list.*` payloads are empty and strict today, so this needs a schema change.
- [ ] GRCY-29 Snapshots and compaction of the event log. This also fixes the full re-reduce on every change. It must keep the time of every check-off per item, which GRCY-26 needs.
- [x] GRCY-30 Undo check-off: tap the ticked item within 3 seconds, or tap the item in **Completed** to put it back on the list.
- [ ] GRCY-31 Manual reordering and shop-aisle ordering. Today the list is grouped by category in catalogue order.

## Temporary shares

- [x] Server: separate event logs, expiry, limits and a Traefik example.
- [ ] Guest page under `/share/<id>`, including its assets, so the proxy bypass covers everything.
- [ ] Creating, sharing and deleting shares in the app.

## Postponed from phase 1

- [x] CI pipeline (lint, typecheck, test, format check, build, Docker image), and a release workflow. See [DEVELOPMENT.md](DEVELOPMENT.md#cicd).
- [ ] Svelte component and end-to-end browser tests (e.g. Playwright). Only data and logic layers are tested automatically today.
- [ ] Long-lived cache headers for `/_app/immutable/*` on the server.
- [ ] Server limits beyond message size, such as per-connection rate limiting and a total event cap.
- [ ] Surface sync errors and server rejections in the UI. Today they are logged to the console.
