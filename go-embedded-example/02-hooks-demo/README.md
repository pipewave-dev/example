# Hooks demo, embedded in Go

A page with one card per React hook, and a backend that runs as several instances:

```
browser ── nginx :8081 ─┬─ backend-1 ─┐
                        ├─ backend-2 ─┼─ Postgres, Valkey
                        └─ backend-3 ─┤
                           actor ─────┘   creates the tables, pushes the clock
```

The actor holds no browser connection, yet its messages arrive. `SendToUser` finds the
instance that holds the session.

| Look at | For |
|---|---|
| `backend/handler.go` | Replies, errors, lifecycle hooks, server push |
| `backend/main.go` | Wiring, health endpoint, settings for several instances |
| `backend/nginx.conf` | Sticky routing, which long polling needs and WebSocket does not |
| `backend/docker-compose.yml` | Start order: storage, then the instance that migrates, then the rest |
| `frontend-react/src/pages` | One file per hook |

## Run

Port 8081 must be free. The backend runs in Docker, so you do not need Go.

```sh
cd backend
docker compose up -d --build --wait
```

In a second terminal:

```sh
cd frontend-react
pnpm install
pnpm dev
```

Open the printed URL and mount the cards. Things to try:

- **Several instances:** open a second tab, mount card 5 in both and compare *held by*.
- **Replay:** mount card 6, open the panel with the PW button, click *Disconnect*, wait a
  few seconds, click *Connect*. The missed ticks arrive at once.
- **Long polling:** run `localStorage.FORCE_LONG_POLLING = "true"` in the browser console
  and reload. Card 1 shows the transport `lp`. To go back, remove the key and open a new
  tab.

The token is the user name. This is not authentication: see `inspectToken` in `main.go`.

## Stop

```sh
cd backend
docker compose down
```
