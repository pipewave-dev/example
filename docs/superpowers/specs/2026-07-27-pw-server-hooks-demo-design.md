# Design: `pw-server-example/02-hooks-demo`

## Goal

Port the embedded-Go `02-hooks-demo` to **server mode**: the pipewave realtime
core runs as the standalone `pipewave-server` container; the app logic runs in a
Node.js/TypeScript backend that pipewave calls over signed HTTP webhooks. This
mirrors how `pw-server-example/01-echo` relates to `01-echo`.

The React frontend is copied **verbatim** from `02-hooks-demo` (only the
`backendEndpoint` changes), proving the client surface is identical across modes.

## Architecture & mapping

```
browser ──ws──▶ pipewave-server ──webhook (inspect_token, handle_message,
                                   on_new_connection_established, on_close_connection)──▶ Node backend
browser ◀─ws── pipewave-server ◀── admin REST (POST /messages/user, GET /sessions/{u})── Node backend
```

| Embedded Go (`02-hooks-demo`)                                   | Server mode (this example)                                                                                     |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `inspectToken` (token = username)                              | webhook `inspect_token`                                                                                        |
| `HandleMessage` switch (ECHO / FIRE_AND_FORGET / ERROR_TEST / REQ_RES / PING) | webhook `handle_message` (sync) → `dispatchMessage()` in `handlers.ts`                            |
| `OnNewRegister` / `OnCloseRegister` → push `SESSION_INFO_UPDATE` | async webhooks `on_new_connection_established` / `on_close_connection` → `GET /sessions/{u}` → `POST /messages/user` |
| goroutine `sendNeverStopClock` (2s) `SendToUser`               | `setInterval` 2s in Node → `POST /api/v1/messages/user`                                                        |
| `catFactBroadcaster` (10s)                                     | **dropped** — the frontend never renders CAT_FACT (dead server-push; YAGNI)                                   |
| `IS_ACTOR` split (broadcaster vs HTTP instance)                | single Node process runs both the webhook receiver and the clock timer; README explains the mapping           |
| `pw.Services().SendToUser / GetUserSessions`                   | admin REST API (`Authorization: Bearer <api-key>`)                                                            |

## Directory layout

```
pw-server-example/02-hooks-demo/
├── README.md
├── backend/
│   ├── package.json            # express + tsx + typescript (same as 01-echo, name changed)
│   ├── tsconfig.json           # copied verbatim from 01-echo
│   ├── .gitignore
│   └── src/
│       ├── index.ts            # express: verify sig → replay guard → switch(event_type); starts clock timer
│       ├── handlers.ts         # dispatchMessage(): pure C2S → reply-frame logic (5 message types)
│       ├── handlers.test.ts
│       ├── session.ts          # formatSessionLines(): admin sessions JSON → 6-col pipe text
│       ├── session.test.ts
│       ├── admin.ts            # thin admin REST client: sendToUser(), getUserSessions()
│       ├── broadcaster.ts      # startClock(): setInterval 2s → NEVER_STOP_CLOCK to default user
│       ├── verify.ts           # copied verbatim from 01-echo
│       └── verify.test.ts      # copied verbatim from 01-echo
├── frontend/                   # copied verbatim from ../../02-hooks-demo/frontend
│   └── src/PipewaveWrapper.tsx # ONLY change: backendEndpoint "localhost:8080"
└── infra/
    ├── docker-compose.yml      # own network + ports (parallel-safe with 01-echo)
    ├── server-config.yaml      # HANDLE_MESSAGE sync; real API key so backend can call admin API
    └── .docker/valkey/         # copied from 01-echo
```

## Component contracts

### `handlers.ts` — `dispatchMessage(inputType, inBytes, now)`

Pure function returning a discriminated result the caller maps to an HTTP
response. No I/O, no admin-API calls (server-push happens elsewhere).

Mirrors the Go `HandleMessage` switch:

| inputType         | result                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------- |
| `ECHO`            | `{ kind: "reply", outputType: "ECHO_RESPONSE", data: inBytes }`                        |
| `FIRE_AND_FORGET` | `{ kind: "noReply" }` (sync response with empty `output_type`)                         |
| `ERROR_TEST`      | `{ kind: "error", message: "intentional error from server: <text>" }` → HTTP 400 `{error}` (surfaced to client verbatim as an error frame) |
| `REQ_RES`         | `{ kind: "reply", outputType: "REQ_RES", data: "Your request has been processed.", delaySec: min(len,6) }` — caller sleeps `delaySec` then replies |
| `PING`            | `{ kind: "reply", outputType: "PONG", data: inBytes }`                                 |
| default           | `{ kind: "noReply" }` (unknown type logged, no frame)                                  |

The `REQ_RES` delay is returned as data (`delaySec`), not slept inside the pure
function, so the function stays synchronous and testable. `index.ts` awaits the
sleep before responding. This reproduces the "short = ack, ≥5 chars = timeout"
behaviour the frontend documents (client timeout is 5s; 5–6s server sleep
exceeds it).

### `session.ts` — `formatSessionLines(userId, sessions)`

`sessions` is the admin API's `GET /api/v1/sessions/{user_id}` result array
(`{instance_id, holder_id, connection_type, status, connected_at}` — 5 fields;
no `user_id`, it's the path param). The frontend's `parseSessionLines` expects
**6 pipe-delimited columns** starting with `userID`. So this function prepends
`userId`:

```
<userId> | <instance_id> | <holder_id> | <connection_type> | <status> | <connected_at>
```

joined by `\n`, one line per session with a non-empty `instance_id` (matches the
Go filter). Returns `""` for no sessions.

### `admin.ts` — admin REST client

- `sendToUser(userId, msgType, payloadBytes)` → `POST /api/v1/messages/user`
  body `{user_id, msg_type, payload}` (payload base64), Bearer API key.
- `getUserSessions(userId)` → `GET /api/v1/sessions/{user_id}` → returns the
  `sessions` array (or `[]` on non-200 / error, logged).

Reads `PIPEWAVE_ADMIN_URL` (default `http://localhost:8081`) and
`PIPEWAVE_API_KEY` (default matches the config's key). Best-effort: logs and
swallows errors so a transient admin-API failure never crashes the receiver.

### `broadcaster.ts` — `startClock(admin, userId)`

`setInterval` every 2s → `admin.sendToUser(userId, "NEVER_STOP_CLOCK",
"unix-ts: <seconds>")`. Returns a stop handle. Started once from `index.ts`
after the public key loads. `defaultUserID = "default"` (same as Go).

### `index.ts` — webhook receiver

Same skeleton as 01-echo's `index.ts` (raw body, Ed25519 verify, replay guard,
`switch(event_type)`), extended:

- `inspect_token` → `{user_id: stripBearer(token), is_anonymous: userId==="", metadata: null}`.
- `handle_message` → `dispatchMessage(...)`; map result to
  `{output_type, data}` (base64) / empty output_type / 400 `{error}`; await the
  `REQ_RES` delay first.
- `on_new_connection_established` and `on_close_connection` → extract
  `data.auth.user_id`; after a 500ms delay (matches Go), fetch sessions and push
  `SESSION_INFO_UPDATE`. Respond 200 immediately (async ack; the push is
  fire-and-forget, does not block the ack).
- default → 200 ack.

`stripBearer` is small and shared logic — define it in `handlers.ts` and import
(01-echo kept it in `echo.ts`).

## Infra / config

`infra/docker-compose.yml` and `server-config.yaml` copied from 01-echo with:

- **Distinct ports** so both server-mode examples can run simultaneously:
  valkey `29105`, postgres `29106`, client `8082`→8080, admin `8083`→8081.
  Frontend `backendEndpoint` and backend `PIPEWAVE_ADMIN_URL` use these host ports.
  Network renamed `pw-server-hooks`.
- **Real API key**: `SERVER.API_KEYS: ["hooks-demo-key"]`; the backend sets
  `PIPEWAVE_API_KEY=hooks-demo-key` (unlike echo, this backend *does* call the
  admin API for server-push and presence).
- `HANDLE_MESSAGE.MODE: sync`, `AUTH.MODE: webhook`, signature enabled — same as
  01-echo.
- CORS `EXACTLY_ORIGINS` keeps `http://localhost:5173` / `127.0.0.1:5173`.

> Decision: distinct ports (not reuse of 01-echo's) so the two examples don't
> collide when run together. The README's port list reflects this.

## Frontend

Copied verbatim from `../../02-hooks-demo/frontend`. The **only** edit is
`src/PipewaveWrapper.tsx`: `backendEndpoint: "localhost:8082"` (client listener
host port), `insecure: true`, `getAccessToken` returns `"default"`. Drop the
`msgpack`/`prismjs` nothing — keep `package.json` as-is (it already matches).
`.npmrc` (Verdaccio registry) copied unchanged.

## Testing

Pure-logic unit tests only, matching 01-echo's `node:test` + `tsx` style:

- `handlers.test.ts` — every `dispatchMessage` branch (echo, fire-and-forget,
  error message text, req_res delay boundary, ping, unknown).
- `session.test.ts` — `formatSessionLines` column order, user_id prepend,
  empty-sessions → `""`, instance_id filter.
- `verify.test.ts` — copied verbatim (Ed25519 accept/reject/garbage).

No admin-API I/O tests (no fetch mocking) — consistent with 01-echo.

## README

Same shape as 01-echo's README: intro, embedded-vs-server framing, prerequisites
(build `pipewave-server:dev`), 4-terminal run steps (infra → backend → frontend
→ browser), the mapping table above, and a stop section. Note the distinct ports
and that this backend, unlike echo, calls the admin API (so the API key matters).

## Out of scope (YAGNI)

- CAT_FACT broadcaster (frontend never uses it).
- `IS_ACTOR`-style instance split (single Node process; README explains).
- `forward`/`disabled` handle_message modes, JWT auth mode, admin-API I/O tests.
