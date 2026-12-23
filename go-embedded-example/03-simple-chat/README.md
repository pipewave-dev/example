# Chat, embedded in Go

One-to-one chat between alice and bob, both shown on one page so you can watch both sides.
A real application has one `PipewaveProvider`, for the signed-in user.

| Look at | For |
|---|---|
| `backend/handler.go` | Checking presence, sending to another user, replying to the sender |
| `frontend-react/src/Chat.tsx` | Delivery ticks with `usePipewaveSendWaitAck`, typing hints |
| `frontend-react/src/App.tsx` | Provider setup, a session id that survives a reload |

Payloads are msgpack. Pipewave treats them as opaque bytes, so any encoding works.

## Run

Ports 8080, 29105 and 29106 must be free.

```sh
cd backend
docker compose up -d --wait   # Postgres and Valkey
go run .
```

In a second terminal:

```sh
cd frontend-react
pnpm install
pnpm dev
```

Open the printed URL and try this:

1. Send a message as alice. It shows `✗ bob is offline`, because bob has not joined.
2. Click *Join* on bob and send again. It arrives and shows `✓`.
3. Click *Leave* on bob, wait 5 seconds, send a message, then click *Join* again. The
   message arrives now: it was kept for bob's session.
4. Click *Leave* and wait a bit more than a minute. Now bob is offline again.

`✓` means that the server accepted the message for a user who is online. It does not mean
that the user has read it. A user counts as online until about a minute after the last
heartbeat, which is also how long messages are kept for a reconnect.

The token is the user name. This is not authentication: see `inspectToken` in `main.go`.

## Stop

Press Ctrl+C in both terminals, then run `docker compose down` in `backend`.
