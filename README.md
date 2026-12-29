# <img src="apps/web/static/icons/logo.svg" alt="" width="40" height="40" align="top" /> Grocry

![Two phones sharing a list: adding items by tapping, creating an item, adding a one-off, checking off with undo, working offline and bringing back a past item](docs/demo.avif)

Finally, a shopping list that doesn't suck.

- **Offline first**: works with no signal; changes sync when you're back online.
- **Live editing**: everyone sharing the list sees changes within about a second.
- **Keyboardless**: add items by tapping through categories, no typing needed.

Grocry is a self-hosted web app (PWA) you install to your phone's home screen. It ships as a single Docker container.

## Usage

- **Add items**: tap **Add**, pick a category, then tap what you need. You can also search, or use **One off** for something you only need this time.
- **Check off**: tap an item on the list. Tap it again within 3 seconds to undo.
- **Bring items back**: open **Completed** (the trolley) and tap an item to put it back on the list.
- **Make it yours**: open a subcategory and tap **Edit** (the pencil) to create, change, delete or restore items.
- **Stay awake**: tap **Screen on** to stop the screen turning off while you shop.

The header icon shows whether you're synced (green Wi-Fi), connecting (arrows) or offline (red plug). Changes apply to everyone sharing the list.

## Features

- **Planned**: suggested items, based on what you've added and bought before.
- **Not planned**: multiple lists. Grocry aims to stay simple and focused on groceries.

## Deployment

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

### Installing on your phone

Open the site in your browser and choose **Add to home screen** (Firefox Android 126+ and Chrome are supported). It then launches full screen and works offline.

## Troubleshooting

- **Stuck on "Connecting…"**: the reverse proxy is probably not forwarding WebSockets on `/ws`. Check `https://<your-host>/healthz` returns `{"ok":true,…}`.
- **No "Add to home screen" option**: the site is not served over HTTPS.
- **No "Screen on" button**: your browser doesn't support the Screen Wake Lock API (Firefox needs version 126+).
- **"A new version is available"**: tap **Reload** to update. Nothing is lost; unsent changes stay on the device.
- **Start a device from scratch**: clear the site's data in the browser. Anything not yet synced on that device is lost.
- **Back up**: copy `grocry.sqlite` from the data volume while the container is stopped.

## Credits

Item and button icons are from [OpenMoji](https://openmoji.org), the open-source emoji and icon project, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Developers: see [DEVELOPMENT.md](DEVELOPMENT.md).
