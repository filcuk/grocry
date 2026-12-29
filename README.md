# <img src="apps/web/static/icons/logo.svg" alt="" width="40" height="40" align="top" /> Grocry

![Two phones sharing a list: adding items by tapping, creating an item, adding a one-off, checking off with undo, working offline and bringing back a past item](docs/demo.avif)

Finally, a mobile shopping list that doesn't suck.

- **Offline first**: changes sync when you're back online.
- **Live editing**: everyone sharing the list sees changes within a second.
- **Keyboardless**: add items by tapping through categories.

Grocry is a self-hosted web app (PWA) you install to your phone's home screen. It ships as a single Docker container.

> [!NOTE]
> Built with substantial help from AI coding assistants, under human direction and review.

## Features

Grocry aims to stay simple and focused on groceries.

- **Planned**: suggested items, based on what you've added and bought before.
- **Not planned**:
  - Multiple lists.
  - Built-in login or user accounts.
  - Native mobile apps.

## Quick start

```sh
docker run -d -p 3000:3000 -v grocry-data:/data ghcr.io/filcuk/grocry
```

Then open <http://localhost:3000>.

## Deployment

Download [`docker-compose.yml`](docker-compose.yml) and start it:

```sh
curl -O https://raw.githubusercontent.com/filcuk/grocry/main/docker-compose.yml
docker compose up -d
```

All environment variables are listed with their defaults in `docker-compose.yml`.

> [!IMPORTANT]
> Grocry has no login: anyone who can reach it can edit the list.

### Behind reverse proxy

[`docker-compose.traefik.yml`](docker-compose.traefik.yml) is an example that asks for a login everywhere except on `/share/*`, which is reserved for temporary lists shared by link. Adjust the host, network and middleware names, then start it with both files:

```sh
docker compose -f docker-compose.yml -f docker-compose.traefik.yml up -d
```

### Using a bind mount

If using bind mount, ensure the folder has permissions set for UID 1000:

```sh
sudo chown -R 1000:1000 data
```

### Installing on your phone

Open the site on your phone over HTTPS. The first time, Grocry offers to install itself, or tells you how if your browser has no install button (Firefox and iOS). Once dismissed, the offer doesn't come back, but **Install app** stays available whenever the list is empty. The installed app launches full screen and works offline.

## Sharing a temporary list

Tap **Shared lists** below your list to create a separate, empty list and send its link to anyone. They can add and tick off items without a login or an install, and can't see your own list. It is deleted for good on the date you choose, or whenever you delete it.

If Grocry is behind a login, let `/share/*` through; see [Behind Traefik](#behind-traefik). Anyone who has the link can use the list and pass the link on.

## Troubleshooting

- **The container keeps restarting**: if you use a bind mount, check that UID 1000 can write to the folder. See [Using a bind mount](#using-a-bind-mount).
- **Stuck on "Connecting…"**: the reverse proxy is probably not forwarding WebSockets on `/ws`. Check `https://<your-host>/healthz` returns `{"ok":true,…}`.
- **No "Screen on" button**: your browser doesn't support the Screen Wake Lock API.
- **"A new version is available"**: tap **Reload** to update. Nothing is lost.

## Credits

Item and button icons are from [OpenMoji](https://openmoji.org), the open-source emoji and icon project, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Developers: see [DEVELOPMENT.md](DEVELOPMENT.md).
