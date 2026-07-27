# 01-echo (server mode)

The same echo demo as [`../../01-echo`](../../01-echo), but the realtime core
runs as the **standalone `pipewave-server` container** instead of being
embedded via the Go `go-pkg` library.

- **Embedded mode** (`../../01-echo`): a Go backend imports `go-pkg`, implements
  `HandleMessage`/`inspectToken` in Go, and mounts `pw.Mux()`.
- **Server mode** (this example): you run the `pipewave-server` container; it
  calls your backend over signed HTTP webhooks. The echo logic here lives in a
  **Node.js/TypeScript** backend — no Go, demonstrating that server mode works
  from any language.

The React frontend is copied **verbatim** from `../../01-echo`: the client
`/gw` + `/issue-tmp-token` surface is identical in both modes.

```
browser ──ws ECHO_REQ──▶ pipewave-server ──webhook handle_message──▶ Node backend
browser ◀─ws ECHO_RES──  pipewave-server ◀──{ECHO_RES, "Got [..]"}──
```

## Prerequisites

Build the `pipewave-server:dev` image once from the `pipewave-gopkg` repo
(sibling checkout):

```sh
cd ../../../../pipewave-gopkg
docker build -t pipewave-server:dev .
```

## Run

Four terminals. Ports 8080, 8081, 9000, 29103, 29104 must be free.

1. **Infra + pipewave-server** (valkey, postgres, the container):
   ```sh
   cd infra
   docker compose up -d
   ```
   The container generates an Ed25519 signing key on first boot (persisted in a
   named volume) and runs migrations against postgres.

2. **App backend** (Node webhook receiver on :9000):
   ```sh
   cd backend
   pnpm install
   pnpm dev
   ```
   On start it fetches the webhook public key from the admin API
   (`localhost:8081`) and verifies every callback's signature.

3. **Frontend** (Vite dev server):
   ```sh
   cd frontend
   pnpm install
   pnpm dev
   ```

4. Open the printed Vite URL, type a message, press Send. You should see
   `Got [<msg>] at HH:MM:SS`. The backend terminal logs `event=inspect_token`
   (once per connection) and `event=handle_message` (per message).

## How it maps to embedded mode

| Embedded (`../../01-echo`) | Server (this example) |
|---|---|
| `inspectToken` Go func | `inspect_token` webhook → `backend/src/index.ts` |
| `HandleMessage` Go func | `handle_message` webhook → `echoReply` in `backend/src/echo.ts` |
| `pw.Mux()` mounted in your Go server | `pipewave-server` container (`infra/`) |
| `pw.Services().SendToUser(...)` | admin REST `POST /api/v1/messages/user` (unused by echo) |

Server-push (backend → client without a request) would use the admin REST API;
the echo demo only needs the two synchronous callbacks, so the backend never
calls it. See the admin API table in
[`pipewave-gopkg/server/README.md`](../../../../pipewave-gopkg/server/README.md).

## Stopping

```sh
cd infra && docker compose down          # add -v to also drop the signing key + db volumes
```
