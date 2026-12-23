# Hooks demo, with pipewave-server

The [embedded hooks demo](../../go-embedded-example/02-hooks-demo) without Go: one card per
React hook, and a Node.js backend that receives webhooks and pushes messages through the
admin REST API.

```
browser ──WebSocket── pipewave-server :8082 ──webhook── backend :9000
                      pipewave-server :8083 ◀──REST──── backend
```

| Look at | For |
|---|---|
| `backend/src/index.ts` | All webhook events, server push, the acknowledgement demo |
| `backend/src/admin.ts` | A small client for the admin REST API |
| `backend/src/handlers.ts` | Replies, errors and slow replies |
| `frontend/src/pages` | One file per hook |

## Run

Ports 8082, 8083 and 9000 must be free. Use three terminals.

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

Open the printed URL and mount the cards. The token is the user name. This is not
authentication: see `inspect_token` in `backend/src/index.ts`.

## Acknowledged server push

Card 9 answers the question "did the browser get my message?". The backend sends to one
session with `ack_timeout_ms`, and the API responds when the client has confirmed:

```sh
curl -X POST localhost:8083/api/v1/messages/session \
  -H "Authorization: Bearer dev-only-api-key" \
  -H "Content-Type: application/json" \
  -d '{"user_id":"default","instance_id":"<session from card 5>","msg_type":"NOTICE","payload":"SGVsbG8=","ack_timeout_ms":3000}'
# {"acked":true}
```

The SDK confirms by itself, before your handler runs. So `acked` means that the message
arrived, not that your code handled it.

## The server image

There is no published image yet. `docker compose up` builds
`pipewave-server:0.2.0-beta.1` from the Go repository the first time, which takes a few
minutes. To build it yourself:

```sh
docker build -t pipewave-server:0.2.0-beta.1 \
  https://github.com/pipewave-dev/go-pkg.git#v0.2.0-beta.1
```

## Stop

```sh
cd infra
docker compose down
```

Adding `-v` also deletes the signing key. The server then creates a new one, so restart the
backend to load it.
