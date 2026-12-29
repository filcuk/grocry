# Grocry

Finally, a shopping list that doesn't suck.

- **Offline first**: works with no signal; changes sync when you're back online.
- **Live editing**: everyone sharing the list sees changes within about a second.
- **Keyboardless**: add items by tapping through categories, no typing needed.

![Two phones sharing a list: adding items by tapping, creating an item, adding a one-off, checking off with undo, working offline and bringing back a past item](docs/demo.avif)

Grocry is a self-hosted web app (PWA) you install to your phone's home screen. It ships as a single Docker container.

## Using it

- **List**: tap an item to check it off. It stays ticked for about 3 seconds, with a bar filling up to show the time left, so you can tap it again to undo. Then it slides off the list but stays in the catalogue for next time.
- **Add**: tap **Add**, then a category, a subcategory and the items you want. Tap an item again to take it back off. **Done** (the tick) returns to the list, and the house returns to all categories.
- **Search**: on the add screen, tap the search box and type. Tap results to add them, or **Create …** to make a new item with that name. The keyboard only opens when you tap the box.
- **One off**: tap **One off**, the last tile on the add screen, and type something you only need this time. It goes on the list and shows in **Completed** afterwards, but never in the categories or search.
- **Your own items**: open a subcategory and tap **Edit** (the pencil) at the bottom of the screen. Then use **New item…** at the end to create one, or tap an item to rename, move, recolour or delete it. Built-in items can be edited too.
- **Deleted items**: in **Edit** mode, items deleted from a subcategory are listed below the others. Tap one to restore it or delete it forever. Both apply to everyone sharing the list.
- **Duplicate an item**: on its edit screen, tap **Duplicate item**. This opens a new item with the same details; change what you need and create it. Save any edits first, as only saved details are copied.
- **Colours**: the item form has a palette. Pick one colour, add a second for a gradient, or use the category's colour. Built-in items can be reset to their original colours.
- **Icons**: when you create an item, a matching icon is picked from its name if there's a clear one (_Red apples_ gets the apple). Tap a suggestion, browse all icons, or choose **No icon**.
- **Screen on**: the header button stops the screen turning off while you shop. It is highlighted when active.
- **Completed**: tap **Completed** (the trolley) on the list or add screens to see what you've checked off, most recent first. Tap an item to put it back on the list. **Clear history** at the bottom empties this view for everyone sharing the list; items stay in the catalogue.
- **Status**: the header icon is a green Wi-Fi symbol when synced, circling arrows while connecting (on start, or when the network returns), or a red plug when offline. If the connection dies silently, it can take up to 20 seconds to notice.

## Running it

```sh
docker compose up -d --build
```

This serves the app on `127.0.0.1:3000` and stores data in the `grocry-data` volume (SQLite at `/data/grocry.sqlite`). See [`docker-compose.yml`](docker-compose.yml).

**Grocry has no login.** Anyone who can reach it can edit the list. Put it behind a reverse proxy that handles authentication (for example Authelia, Authentik or HTTP basic auth). The proxy must:

- serve it over HTTPS (needed for installing the app and for the service worker), and
- forward WebSocket upgrades on `/ws`.

Configuration (environment variables):

| Variable    | Default   | Purpose                                     |
| ----------- | --------- | ------------------------------------------- |
| `PORT`      | `3000`    | HTTP port                                   |
| `HOST`      | `0.0.0.0` | Bind address                                |
| `DATA_DIR`  | `/data`   | SQLite location                             |
| `LOG_LEVEL` | `info`    | `fatal`, `error`, `warn`, `info` or `debug` |

### App icons

The app icons are included in `apps/web/static/`. To use your own, replace these files before building:

| File                          | Size                                              |
| ----------------------------- | ------------------------------------------------- |
| `icons/icon-192.png`          | 192×192                                           |
| `icons/icon-512.png`          | 512×512                                           |
| `icons/icon-512-maskable.png` | 512×512 (maskable, keep content in the safe zone) |
| `icons/apple-touch-icon.png`  | 180×180                                           |
| `icons/logo.svg`              | Square, transparent (app header)                  |
| `favicon.png`                 | 48×48                                             |

### Installing on your phone

Open the site in your browser and choose **Add to home screen** (Firefox Android 126+ and Chrome are supported). It then launches full screen and works offline.

## Troubleshooting

- **Stuck on "Connecting…"**: the reverse proxy is probably not forwarding WebSockets on `/ws`. Check `https://<your-host>/healthz` returns `{"ok":true,…}`.
- **No "Add to home screen" option**: the site is not served over HTTPS, or the app icons are missing.
- **No "Screen on" button**: your browser doesn't support the Screen Wake Lock API (Firefox needs version 126+).
- **"A new version is available"**: tap **Reload** to update. Nothing is lost; unsent changes stay on the device.
- **Start a device from scratch**: clear the site's data in the browser. Anything not yet synced on that device is lost.
- **Back up**: copy `grocry.sqlite` from the data volume while the container is stopped.

## Credits

Item and button icons are from [OpenMoji](https://openmoji.org), the open-source emoji and icon project, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Developers: see [DEVELOPMENT.md](DEVELOPMENT.md).
