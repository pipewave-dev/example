# 02-hooks-demo (server mode)

The same hooks demo as [`../../02-hooks-demo`](../../02-hooks-demo), but the
realtime core runs as the standalone **`pipewave-server` container** instead of
being embedded via the Go `go-pkg` library.

- **Embedded mode** (`../../02-hooks-demo`): a Go backend imports `go-pkg`,
  implements `HandleMessage`/`inspectToken` and the connection-lifecycle hooks
  in Go, and pushes server messages with `pw.Services().SendToUser(...)`.
- **Server mode** (this example): you run the `pipewave-server` container; it
  calls your backend over signed HTTP webhooks, and your backend pushes messages
  back through the admin REST API. The logic here lives in a **Node.js/TypeScript**
  backend — no Go.

The React frontend is copied **verbatim** from `../../02-hooks-demo` (only the
`backendEndpoint` changes to the container's client listener).

## How it maps to embedded mode

| Embedded (`../../02-hooks-demo`)                       | Server (this example)                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `inspectToken` Go func                                 | `inspect_token` webhook → `backend/src/index.ts`                                                        |
| `HandleMessage` switch                                 | `handle_message` webhook → `dispatchMessage` in `backend/src/handlers.ts`                               |
| `OnNewRegister` / `OnCloseRegister` hooks              | `on_new_connection_established` / `on_close_connection` webhooks → session query + `SESSION_INFO_UPDATE` |
| `sendNeverStopClock` goroutine (2s)                    | `startClock` timer in `backend/src/broadcaster.ts` (2s)                                                 |
| `pw.Services().SendToUser` / `GetUserSessions`         | admin REST API (`POST /api/v1/messages/user`, `GET /api/v1/sessions/{user}`) via `backend/src/admin.ts` |
| `IS_ACTOR` broadcaster/HTTP split                      | single Node process runs both the webhook receiver and the clock timer                                  |
| `catFactBroadcaster`                                   | dropped — the frontend never rendered CAT_FACT                                                          |

Unlike the echo demo, this backend **does** call the admin API (for server-push
and presence), so the API key in `infra/server-config.yaml` must match the
backend's `PIPEWAVE_API_KEY`.

## Prerequisites

Build the `pipewave-server:dev` image once from the `pipewave-gopkg` repo
(sibling checkout):

```sh
cd ../../../pipewave-gopkg
docker build -t pipewave-server:dev .
```

## Run

Four terminals. Ports 8082, 8083, 9000, 29105, 29106 must be free (distinct from
the echo demo's, so both can run at once).

1. **Infra + pipewave-server**:
   ```sh
   cd infra
   docker compose up -d
   ```

2. **App backend** (Node webhook receiver on :9000):
   ```sh
   cd backend
   pnpm install
   pnpm dev
   ```
   On start it fetches the webhook public key from the admin API
   (`localhost:8083`) and starts the `NEVER_STOP_CLOCK` timer.

3. **Frontend** (Vite dev server):
   ```sh
   cd frontend
   pnpm install
   pnpm dev
   ```

4. Open the printed Vite URL. Mount the cards to exercise each hook: Echo,
   Fire-and-Forget, Error, Request→Ack, the server-push clock, and the
   session-info table (open a second tab to see it update).

## Stopping

```sh
cd infra && docker compose down          # add -v to also drop the signing key + db volumes
```
