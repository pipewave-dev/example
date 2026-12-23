# Echo, with pipewave-server

The [embedded echo example](../../go-embedded-example/01-echo) without Go. Pipewave runs as
a separate server and calls a Node.js backend over signed HTTP webhooks.

```
browser ──WebSocket── pipewave-server :8080 ──webhook── backend :9000
```

| Look at | For |
|---|---|
| `backend/src/index.ts` | The webhook endpoint: `inspect_token` and `handle_message` |
| `backend/src/verify.ts` | Verifying the Ed25519 signature |
| `infra/server-config.yaml` | A minimal server configuration |
| `frontend` | The same React client as in embedded mode, with another endpoint |

## Run

Ports 8080, 8081 and 9000 must be free. Use three terminals.

```sh
cd infra
docker compose up -d --wait   # pipewave-server, Postgres, Valkey
```

```sh
cd backend
pnpm install
pnpm dev
```

```sh
cd frontend
pnpm install
pnpm dev
```

Open the printed URL, type a message and press Enter. You see `Got [hello] at 09:05:03`,
and the backend logs `inspect_token` once and `handle_message` for every message.

The token is the user name. This is not authentication: see `inspect_token` in
`backend/src/index.ts`.

## The server image

There is no published image yet. `docker compose up` builds
`pipewave-server:0.2.0-beta.1` from the Go repository the first time, which takes a few
minutes. To build it yourself:

```sh
docker build -t pipewave-server:0.2.0-beta.1 \
  https://github.com/pipewave-dev/go-pkg.git#v0.2.0-beta.1
```

## Embedded and server mode compared

| Embedded | Server |
|---|---|
| `InspectToken` | `inspect_token` webhook |
| `HandleMessage` | `handle_message` webhook |
| `pw.Mux()` in your Go server | the `pipewave-server` container |
| `pw.Services().SendToUser(...)` | `POST /api/v1/messages/user`, see [02-hooks-demo](../02-hooks-demo) |

## Stop

```sh
cd infra
docker compose down
```

Adding `-v` also deletes the signing key. The server then creates a new one, so restart the
backend to load it.
