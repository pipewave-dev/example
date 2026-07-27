# pw-server-example/02-hooks-demo Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the embedded-Go `02-hooks-demo` to server mode — a Node/TypeScript webhook backend + the `pipewave-server` container — with the React frontend copied verbatim.

**Architecture:** The `pipewave-server` container terminates the browser WebSocket and calls the Node backend over signed HTTP webhooks (`inspect_token`, `handle_message`, `on_new_connection_established`, `on_close_connection`). The backend answers sync callbacks and, for server-push (`NEVER_STOP_CLOCK`, `SESSION_INFO_UPDATE`), calls the pipewave admin REST API. Mirrors `pw-server-example/01-echo`.

**Tech Stack:** Node 24 + TypeScript (ESM, `tsx`), Express 5, `node:test`, `node:crypto` (Ed25519); Docker Compose (valkey, postgres, `pipewave-server:dev`); Vite + React 19 frontend (`@pipewave/react`).

## Global Constraints

- Base directory for all paths: `pw-server-example/02-hooks-demo/` under repo root `pipewave-example`.
- Backend is ESM (`"type": "module"`); intra-package imports use explicit `.ts` extensions (e.g. `import { x } from "./handlers.ts"`) — matches 01-echo's `tsconfig` (`allowImportingTsExtensions`, `verbatimModuleSyntax`).
- Message payloads over the admin API and webhooks are **base64** JSON strings (opaque bytes to pipewave).
- `defaultUserID = "default"` (same as the Go demo; every connection authenticates as user `default`).
- Distinct host ports so this runs alongside `01-echo` server mode: valkey `29105`, postgres `29106`, client listener `8082`→container 8080, admin listener `8083`→container 8081.
- Admin API key: `hooks-demo-key`. Backend env: `PIPEWAVE_ADMIN_URL=http://localhost:8083`, `PIPEWAVE_API_KEY=hooks-demo-key`.
- Frontend `backendEndpoint: "localhost:8082"`.
- C2S message types: `ECHO`, `FIRE_AND_FORGET`, `ERROR_TEST`, `REQ_RES`, `PING`. S2C: `ECHO_RESPONSE`, `PONG`, `SESSION_INFO_UPDATE`, `NEVER_STOP_CLOCK`. (No `CAT_FACT` — dropped.)
- `pipewave-server:dev` image must be built once from the sibling `pipewave-gopkg` checkout.

---

### Task 1: Infra scaffold (compose + config + valkey)

**Files:**
- Create: `pw-server-example/02-hooks-demo/infra/docker-compose.yml`
- Create: `pw-server-example/02-hooks-demo/infra/server-config.yaml`
- Create: `pw-server-example/02-hooks-demo/infra/.gitignore`
- Create: `pw-server-example/02-hooks-demo/infra/.docker/valkey/Dockerfile`
- Create: `pw-server-example/02-hooks-demo/infra/.docker/valkey/valkey.conf`

**Interfaces:**
- Produces: client listener on host `:8082`, admin API on host `:8083` (Bearer `hooks-demo-key`), callbacks POSTed to `http://host.docker.internal:9000/pipewave/callback`.

- [ ] **Step 1: Create the valkey docker files**

`.docker/valkey/Dockerfile`:
```dockerfile
FROM valkey/valkey
COPY valkey.conf /usr/local/etc/valkey/valkey.conf
CMD [ "valkey-server", "/usr/local/etc/valkey/valkey.conf" ]
```

`.docker/valkey/valkey.conf`:
```conf
# https://github.com/valkey-io/valkey/blob/unstable/valkey.conf

databases 16
requirepass veryStrongP@ssw0rd
replica-serve-stale-data no
```

- [ ] **Step 2: Create `infra/.gitignore`**

```gitignore
tmp/
webhook_ed25519.key
*.log
.DS_Store
```

- [ ] **Step 3: Create `infra/server-config.yaml`**

```yaml
# server-config.yaml — config for the pipewave-server container (hooks demo).
# Core sections plus the container-only SERVER section. The docker-compose
# override rewrites VALKEY/POSTGRES/CALLBACKS to in-network addresses.

INFO:
  ENV: "development" # required — EnvType.Validate() panics if blank
  POD_NAME: "pw-server-hooks"

AUTO_MIGRATION: true

ANONYMOUS_INSTANCE:
  SECRET: "dev-anonymous-instance-secret-change-me" # required

CORS:
  ENABLED: true
  EXACTLY_ORIGINS:
    - "http://localhost:5173"
    - "http://127.0.0.1:5173"

WORKER_POOL:
  BUFFER: 100
  UPPER_THRESHOLD: 80
  LOWER_THRESHOLD: 20

VALKEY:
  PRIMARY_ADDRESS: "localhost:29105"
  REPLICA_ADDRESS: "localhost:29105"
  PASSWORD: "veryStrongP@ssw0rd"
  DB_INDEX: 0

POSTGRES:
  CREATE_TABLES: true
  HOST: "localhost"
  PORT: 29106
  DB_NAME: "postgres"
  USER: "postgres"
  PASSWORD: "postgres"
  SSL_MODE: "disable"
  MAX_CONNS: 15
  MIN_CONNS: 1

SERVER:
  CLIENT_ADDR: ":8080"
  ADMIN_ADDR: ":8081"
  API_KEYS: ["hooks-demo-key"] # backend calls the admin API for server-push
  REPOSITORY: "postgres"
  AUTH:
    MODE: "webhook" # inspect_token callback (token-as-username)
  CALLBACKS:
    BASE_URL: "http://localhost:9000/pipewave/callback"
    SIGNATURE:
      MODE: "enabled"
      SIGNING_KEY_FILE: "webhook_ed25519.key"
    HANDLE_MESSAGE:
      MODE: "sync" # blocking POST; response becomes the reply frame
      TIMEOUT: "8s" # REQ_RES sleeps up to 6s; keep headroom above that
    SYNC_TIMEOUT: "3s"
    ASYNC_RETRY_MAX: 6
```

- [ ] **Step 4: Create `infra/docker-compose.yml`**

```yaml
services:
  valkey:
    build:
      context: ./.docker/valkey
      dockerfile: Dockerfile
    ports:
      - 29105:6379
    command: valkey-server /usr/local/etc/valkey/valkey.conf
    networks:
      - pw-server-hooks

  postgres:
    image: postgres:16-alpine
    environment:
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=postgres
      - POSTGRES_DB=postgres
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d postgres"]
      interval: 2s
      timeout: 5s
      retries: 15
      start_period: 5s
    ports:
      - "29106:5432"
    volumes:
      - ./tmp/postgres-data:/var/lib/postgresql/data
    networks:
      - pw-server-hooks

  pipewave-server:
    # Build this image once from the pipewave-gopkg repo:
    #   cd ../../../../pipewave-gopkg && docker build -t pipewave-server:dev .
    image: pipewave-server:dev
    ports:
      - "8082:8080" # client listener (browsers)
      - "8083:8081" # admin REST API
    extra_hosts:
      - "host.docker.internal:host-gateway"
    volumes:
      - ./server-config.yaml:/etc/pipewave/config.yaml:ro
      - ./server-config.yaml:/home/nonroot/etc/pipewave/config.yaml:ro
      - pipewave-server-data:/home/nonroot
    configs:
      - source: pipewave-docker-overrides
        target: /etc/pipewave/docker-overrides.yaml
      - source: pipewave-docker-overrides
        target: /home/nonroot/etc/pipewave/docker-overrides.yaml
    command: ["-config", "/etc/pipewave/config.yaml,/etc/pipewave/docker-overrides.yaml"]
    depends_on:
      - valkey
      - postgres
    networks:
      - pw-server-hooks

networks:
  pw-server-hooks:
    driver: bridge

volumes:
  pipewave-server-data:

configs:
  pipewave-docker-overrides:
    content: |
      VALKEY:
        PRIMARY_ADDRESS: "valkey:6379"
        REPLICA_ADDRESS: "valkey:6379"
      POSTGRES:
        HOST: "postgres"
        PORT: 5432
      SERVER:
        CALLBACKS:
          BASE_URL: "http://host.docker.internal:9000/pipewave/callback"
```

- [ ] **Step 5: Validate compose syntax**

Run: `cd pw-server-example/02-hooks-demo/infra && docker compose config -q && echo OK`
Expected: prints `OK`, no error. (Does not require the image to exist.)

- [ ] **Step 6: Commit**

```bash
git add pw-server-example/02-hooks-demo/infra
git commit -m "feat(hooks-demo): infra scaffold for server mode"
```

---

### Task 2: Backend package scaffold + verify.ts (copied)

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/package.json`
- Create: `pw-server-example/02-hooks-demo/backend/tsconfig.json`
- Create: `pw-server-example/02-hooks-demo/backend/.gitignore`
- Create: `pw-server-example/02-hooks-demo/backend/src/verify.ts`
- Test: `pw-server-example/02-hooks-demo/backend/src/verify.test.ts`

**Interfaces:**
- Produces: `verifySignature(pubKeyB64: string, body: Buffer, sigB64: string): boolean`.
- Produces: npm scripts `dev`, `start`, `build`, `test`.

- [ ] **Step 1: Create `backend/.gitignore`**

```gitignore
node_modules
dist
*.log
.DS_Store
*.local
```

- [ ] **Step 2: Create `backend/package.json`**

```json
{
  "name": "pw-server-hooks-backend",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "start": "tsx src/index.ts",
    "build": "tsc --noEmit",
    "test": "tsx --test src/**/*.test.ts"
  },
  "dependencies": {
    "express": "^5.1.0"
  },
  "devDependencies": {
    "@types/express": "^5.0.0",
    "@types/node": "^24.12.0",
    "tsx": "^4.19.2",
    "typescript": "~5.9.3"
  }
}
```

- [ ] **Step 3: Create `backend/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2023"],
    "types": ["node"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "verbatimModuleSyntax": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Create `backend/src/verify.ts`** (verbatim from 01-echo)

```typescript
import { createPublicKey, verify as cryptoVerify } from "node:crypto";

// Fixed SPKI DER prefix for an Ed25519 public key (RFC 8410). The raw 32-byte
// key is appended to form a 44-byte SPKI structure Node can import.
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/**
 * Verify an Ed25519 signature over the raw request body.
 * pubKeyB64 is the raw 32-byte key (base64) from GET /api/v1/webhook/public-key.
 * Returns false on any malformed input instead of throwing.
 */
export function verifySignature(pubKeyB64: string, body: Buffer, sigB64: string): boolean {
  try {
    const raw = Buffer.from(pubKeyB64, "base64");
    if (raw.length !== 32) return false;
    const spki = Buffer.concat([ED25519_SPKI_PREFIX, raw]);
    const keyObject = createPublicKey({ key: spki, format: "der", type: "spki" });
    const sig = Buffer.from(sigB64, "base64");
    return cryptoVerify(null, body, keyObject, sig);
  } catch {
    return false;
  }
}
```

- [ ] **Step 5: Create `backend/src/verify.test.ts`** (verbatim from 01-echo)

```typescript
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign, createPublicKey } from "node:crypto";
import { verifySignature } from "./verify.ts";

// Extract the raw 32-byte public key (base64) from a generated keypair, the
// same format pipewave's GET /api/v1/webhook/public-key returns.
function rawPubKeyB64(pub: ReturnType<typeof createPublicKey>): string {
  const spki = pub.export({ type: "spki", format: "der" });
  return Buffer.from(spki.subarray(spki.length - 32)).toString("base64");
}

test("verifySignature accepts a valid Ed25519 signature over the raw body", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const body = Buffer.from(JSON.stringify({ hello: "world" }));
  const sig = sign(null, body, privateKey).toString("base64");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), body, sig), true);
});

test("verifySignature rejects a tampered body", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const body = Buffer.from("original");
  const sig = sign(null, body, privateKey).toString("base64");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), Buffer.from("tampered"), sig), false);
});

test("verifySignature rejects garbage signature without throwing", () => {
  const { publicKey } = generateKeyPairSync("ed25519");
  assert.equal(verifySignature(rawPubKeyB64(publicKey), Buffer.from("x"), "!!notbase64!!"), false);
});
```

- [ ] **Step 6: Install and run tests**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm install && pnpm test`
Expected: 3 tests pass.

- [ ] **Step 7: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/package.json pw-server-example/02-hooks-demo/backend/tsconfig.json pw-server-example/02-hooks-demo/backend/.gitignore pw-server-example/02-hooks-demo/backend/src/verify.ts pw-server-example/02-hooks-demo/backend/src/verify.test.ts pw-server-example/02-hooks-demo/backend/pnpm-lock.yaml
git commit -m "feat(hooks-demo): backend scaffold + Ed25519 verify"
```

---

### Task 3: `handlers.ts` — message dispatch (TDD)

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/src/handlers.ts`
- Test: `pw-server-example/02-hooks-demo/backend/src/handlers.test.ts`

**Interfaces:**
- Produces message-type constants: `MSG_ECHO="ECHO"`, `MSG_FIRE_AND_FORGET="FIRE_AND_FORGET"`, `MSG_ERROR_TEST="ERROR_TEST"`, `MSG_REQ_RES="REQ_RES"`, `MSG_PING="PING"`, `MSG_ECHO_RESPONSE="ECHO_RESPONSE"`, `MSG_PONG="PONG"`.
- Produces `stripBearer(token: string): string`.
- Produces `type DispatchResult = { kind: "reply"; outputType: string; data: Uint8Array; delaySec?: number } | { kind: "noReply" } | { kind: "error"; message: string }`.
- Produces `dispatchMessage(inputType: string, inBytes: Uint8Array): DispatchResult`.

- [ ] **Step 1: Write the failing tests**

`backend/src/handlers.test.ts`:
```typescript
import { test } from "node:test";
import assert from "node:assert/strict";
import { dispatchMessage, stripBearer } from "./handlers.ts";

const enc = new TextEncoder();
const dec = new TextDecoder();

test("ECHO replies with ECHO_RESPONSE echoing the exact bytes", () => {
  const r = dispatchMessage("ECHO", enc.encode("hi there"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "ECHO_RESPONSE");
  assert.equal(dec.decode(r.data), "hi there");
  assert.equal(r.delaySec, undefined);
});

test("PING replies with PONG echoing the bytes", () => {
  const r = dispatchMessage("PING", enc.encode("2026"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "PONG");
  assert.equal(dec.decode(r.data), "2026");
});

test("FIRE_AND_FORGET produces no reply", () => {
  assert.equal(dispatchMessage("FIRE_AND_FORGET", enc.encode("x")).kind, "noReply");
});

test("unknown type produces no reply", () => {
  assert.equal(dispatchMessage("WHATEVER", enc.encode("x")).kind, "noReply");
});

test("ERROR_TEST returns an error carrying the payload text", () => {
  const r = dispatchMessage("ERROR_TEST", enc.encode("boom"));
  assert.equal(r.kind, "error");
  if (r.kind !== "error") return;
  assert.equal(r.message, "intentional error from server: boom");
});

test("REQ_RES short message: delay <5s (ack path)", () => {
  const r = dispatchMessage("REQ_RES", enc.encode("hi"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.outputType, "REQ_RES");
  assert.equal(dec.decode(r.data), "Your request has been processed.");
  assert.equal(r.delaySec, 2); // min(len("hi"), 6) = 2
});

test("REQ_RES long message: delay capped at 6s (timeout path)", () => {
  const r = dispatchMessage("REQ_RES", enc.encode("hello world"));
  assert.equal(r.kind, "reply");
  if (r.kind !== "reply") return;
  assert.equal(r.delaySec, 6); // min(11, 6) = 6
});

test("stripBearer removes the Bearer prefix and surrounding whitespace", () => {
  assert.equal(stripBearer("Bearer alice"), "alice");
  assert.equal(stripBearer("  Bearer   bob "), "bob");
  assert.equal(stripBearer("carol"), "carol");
  assert.equal(stripBearer(""), "");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm exec tsx --test src/handlers.test.ts`
Expected: FAIL — cannot find `./handlers.ts`.

- [ ] **Step 3: Write `backend/src/handlers.ts`**

```typescript
const encoder = new TextEncoder();
const decoder = new TextDecoder();

// C2S message types (client → server).
export const MSG_ECHO = "ECHO";
export const MSG_FIRE_AND_FORGET = "FIRE_AND_FORGET";
export const MSG_ERROR_TEST = "ERROR_TEST";
export const MSG_REQ_RES = "REQ_RES";
export const MSG_PING = "PING";

// S2C message types (server → client) used by handle_message replies.
export const MSG_ECHO_RESPONSE = "ECHO_RESPONSE";
export const MSG_PONG = "PONG";

/** Outcome of handling one client message. `delaySec` (REQ_RES only) tells the
 *  caller to sleep that many seconds before sending the reply frame. */
export type DispatchResult =
  | { kind: "reply"; outputType: string; data: Uint8Array; delaySec?: number }
  | { kind: "noReply" }
  | { kind: "error"; message: string };

/**
 * Pure port of the Go demo's HandleMessage switch. No I/O — server-push
 * (NEVER_STOP_CLOCK, SESSION_INFO_UPDATE) is handled elsewhere.
 */
export function dispatchMessage(inputType: string, inBytes: Uint8Array): DispatchResult {
  switch (inputType) {
    case MSG_ECHO:
      return { kind: "reply", outputType: MSG_ECHO_RESPONSE, data: inBytes };

    case MSG_PING:
      return { kind: "reply", outputType: MSG_PONG, data: inBytes };

    case MSG_FIRE_AND_FORGET:
      return { kind: "noReply" };

    case MSG_ERROR_TEST:
      return { kind: "error", message: `intentional error from server: ${decoder.decode(inBytes)}` };

    case MSG_REQ_RES: {
      // Short (<5 chars) messages ack within the client's 5s timeout; 5+ chars
      // sleep 5–6s and time out — matches the Go demo (min(len, 6)).
      const delaySec = Math.min(decoder.decode(inBytes).length, 6);
      return {
        kind: "reply",
        outputType: MSG_REQ_RES,
        data: encoder.encode("Your request has been processed."),
        delaySec,
      };
    }

    default:
      return { kind: "noReply" };
  }
}

/** Trim whitespace and a leading "Bearer " — mirrors the Go demo's trimToken. */
export function stripBearer(token: string): string {
  let t = token.trim();
  if (t.startsWith("Bearer ")) t = t.slice("Bearer ".length);
  return t.trim();
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm exec tsx --test src/handlers.test.ts`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/src/handlers.ts pw-server-example/02-hooks-demo/backend/src/handlers.test.ts
git commit -m "feat(hooks-demo): message dispatch logic"
```

---

### Task 4: `session.ts` — session-info formatting (TDD)

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/src/session.ts`
- Test: `pw-server-example/02-hooks-demo/backend/src/session.test.ts`

**Interfaces:**
- Produces `interface AdminSession { instance_id: string; holder_id: string; connection_type: string; status: string; connected_at: string }`.
- Produces `formatSessionLines(userId: string, sessions: AdminSession[]): string`.

The admin API `GET /api/v1/sessions/{user_id}` returns rows **without** `user_id` (it's the path param). The frontend's `parseSessionLines` expects 6 pipe-delimited columns beginning with `userID`, so this prepends `userId`. Rows with an empty `instance_id` are skipped (matches the Go filter). Columns joined with ` | `, rows joined with `\n`.

- [ ] **Step 1: Write the failing tests**

`backend/src/session.test.ts`:
```typescript
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatSessionLines } from "./session.ts";

test("formats one session as 6 pipe-delimited columns with userId first", () => {
  const out = formatSessionLines("default", [
    {
      instance_id: "i1",
      holder_id: "h1",
      connection_type: "websocket",
      status: "active",
      connected_at: "2026-07-27T09:00:00Z",
    },
  ]);
  assert.equal(
    out,
    "default | i1 | h1 | websocket | active | 2026-07-27T09:00:00Z",
  );
});

test("joins multiple sessions with newlines", () => {
  const out = formatSessionLines("default", [
    { instance_id: "i1", holder_id: "h1", connection_type: "websocket", status: "active", connected_at: "t1" },
    { instance_id: "i2", holder_id: "h2", connection_type: "longpolling", status: "active", connected_at: "t2" },
  ]);
  assert.equal(out.split("\n").length, 2);
  assert.match(out, /^default \| i1 /);
  assert.match(out.split("\n")[1], /^default \| i2 /);
});

test("skips sessions with an empty instance_id", () => {
  const out = formatSessionLines("default", [
    { instance_id: "", holder_id: "h0", connection_type: "websocket", status: "gone", connected_at: "t0" },
    { instance_id: "i1", holder_id: "h1", connection_type: "websocket", status: "active", connected_at: "t1" },
  ]);
  assert.equal(out, "default | i1 | h1 | websocket | active | t1");
});

test("returns empty string when there are no sessions", () => {
  assert.equal(formatSessionLines("default", []), "");
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm exec tsx --test src/session.test.ts`
Expected: FAIL — cannot find `./session.ts`.

- [ ] **Step 3: Write `backend/src/session.ts`**

```typescript
/** One row of the admin API's GET /api/v1/sessions/{user_id} response.
 *  Note: no `user_id` — it is the path parameter. */
export interface AdminSession {
  instance_id: string;
  holder_id: string;
  connection_type: string;
  status: string;
  connected_at: string;
}

/**
 * Render sessions as the pipe-delimited text the SESSION_INFO_UPDATE frame
 * carries. The frontend's parseSessionLines expects 6 columns starting with
 * userID, so we prepend `userId` (the admin rows omit it). Sessions with an
 * empty instance_id are skipped — mirrors the Go demo's filter.
 */
export function formatSessionLines(userId: string, sessions: AdminSession[]): string {
  return sessions
    .filter((s) => s.instance_id !== "")
    .map((s) =>
      [userId, s.instance_id, s.holder_id, s.connection_type, s.status, s.connected_at].join(" | "),
    )
    .join("\n");
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm exec tsx --test src/session.test.ts`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/src/session.ts pw-server-example/02-hooks-demo/backend/src/session.test.ts
git commit -m "feat(hooks-demo): session-info formatting"
```

---

### Task 5: `admin.ts` — admin REST client

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/src/admin.ts`

**Interfaces:**
- Consumes: `AdminSession` from `./session.ts`.
- Produces `class AdminClient { constructor(baseUrl: string, apiKey: string); sendToUser(userId: string, msgType: string, payload: Uint8Array): Promise<void>; getUserSessions(userId: string): Promise<AdminSession[]> }`.

No unit test — this is thin I/O (consistent with 01-echo, which does not test its admin/network paths). It is exercised end-to-end via the running demo.

- [ ] **Step 1: Write `backend/src/admin.ts`**

```typescript
import type { AdminSession } from "./session.ts";

/**
 * Thin client for the pipewave-server admin REST API (the server-mode
 * replacement for pw.Services() calls in embedded mode). Best-effort: every
 * method logs and swallows failures so a transient admin-API error never
 * crashes the webhook receiver.
 */
export class AdminClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      "Content-Type": "application/json",
    };
  }

  /** POST /api/v1/messages/user — push to every session of a user. */
  async sendToUser(userId: string, msgType: string, payload: Uint8Array): Promise<void> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/messages/user`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({
          user_id: userId,
          msg_type: msgType,
          payload: Buffer.from(payload).toString("base64"),
        }),
      });
      if (!res.ok) {
        console.warn(`sendToUser ${msgType} -> ${userId} failed: status ${res.status}`);
      }
    } catch (err) {
      console.warn(`sendToUser ${msgType} -> ${userId} error: ${String(err)}`);
    }
  }

  /** GET /api/v1/sessions/{user_id} — current sessions; [] on any failure. */
  async getUserSessions(userId: string): Promise<AdminSession[]> {
    try {
      const res = await fetch(`${this.baseUrl}/api/v1/sessions/${encodeURIComponent(userId)}`, {
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });
      if (!res.ok) {
        console.warn(`getUserSessions ${userId} failed: status ${res.status}`);
        return [];
      }
      const body = (await res.json()) as { sessions?: AdminSession[] };
      return body.sessions ?? [];
    } catch (err) {
      console.warn(`getUserSessions ${userId} error: ${String(err)}`);
      return [];
    }
  }
}
```

- [ ] **Step 2: Type-check**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm build`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/src/admin.ts
git commit -m "feat(hooks-demo): admin REST API client"
```

---

### Task 6: `broadcaster.ts` — NEVER_STOP_CLOCK timer

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/src/broadcaster.ts`

**Interfaces:**
- Consumes: `AdminClient` from `./admin.ts`.
- Produces `const MSG_NEVER_STOP_CLOCK = "NEVER_STOP_CLOCK"`.
- Produces `startClock(admin: AdminClient, userId: string): NodeJS.Timeout` — a 2s interval pushing `unix-ts: <seconds>` to `userId`.

No unit test (pure timer + I/O; exercised end-to-end).

- [ ] **Step 1: Write `backend/src/broadcaster.ts`**

```typescript
import type { AdminClient } from "./admin.ts";

export const MSG_NEVER_STOP_CLOCK = "NEVER_STOP_CLOCK";

const encoder = new TextEncoder();

/**
 * Server-push port of the Go demo's sendNeverStopClock goroutine: every 2s,
 * push `unix-ts: <seconds>` to the user via the admin API. Returns the timer
 * handle so the caller could clearInterval it (the demo runs it forever).
 */
export function startClock(admin: AdminClient, userId: string): NodeJS.Timeout {
  return setInterval(() => {
    const seconds = Math.floor(Date.now() / 1000);
    void admin.sendToUser(userId, MSG_NEVER_STOP_CLOCK, encoder.encode(`unix-ts: ${seconds}`));
  }, 2000);
}
```

- [ ] **Step 2: Type-check**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm build`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/src/broadcaster.ts
git commit -m "feat(hooks-demo): NEVER_STOP_CLOCK broadcaster timer"
```

---

### Task 7: `index.ts` — webhook receiver wiring

**Files:**
- Create: `pw-server-example/02-hooks-demo/backend/src/index.ts`

**Interfaces:**
- Consumes: `dispatchMessage`, `stripBearer` (from `./handlers.ts`); `verifySignature` (`./verify.ts`); `AdminClient` (`./admin.ts`); `formatSessionLines` (`./session.ts`); `startClock` (`./broadcaster.ts`). `MSG_SESSION_INFO_UPDATE` and `DEFAULT_USER_ID` are defined locally in `index.ts`.

- [ ] **Step 1: Write `backend/src/index.ts`**

```typescript
import express from "express";
import type { Request, Response } from "express";
import { dispatchMessage, stripBearer } from "./handlers.ts";
import { verifySignature } from "./verify.ts";
import { AdminClient } from "./admin.ts";
import { formatSessionLines } from "./session.ts";
import { startClock } from "./broadcaster.ts";

const PORT = Number(process.env.PORT ?? 9000);
const ADMIN_URL = process.env.PIPEWAVE_ADMIN_URL ?? "http://localhost:8083";
const API_KEY = process.env.PIPEWAVE_API_KEY ?? "hooks-demo-key";
const MAX_SKEW_MS = 5 * 60 * 1000;

// Every connection authenticates as user "default" (token-as-username), so all
// server-push targets this single user — same as the Go demo's defaultUserID.
const DEFAULT_USER_ID = "default";
const MSG_SESSION_INFO_UPDATE = "SESSION_INFO_UPDATE";

const admin = new AdminClient(ADMIN_URL, API_KEY);

interface Meta {
  sent_at: number;
  id: string;
  event_type: string;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Push the current session list to the user. Delayed slightly so the new/closed
// session is reflected in the service before we query it (matches the Go demo's
// 500ms AfterFunc). Fire-and-forget: never blocks the webhook ack.
function scheduleSessionInfoUpdate(userId: string): void {
  if (!userId) return;
  setTimeout(() => {
    void (async () => {
      const sessions = await admin.getUserSessions(userId);
      await admin.sendToUser(userId, MSG_SESSION_INFO_UPDATE, new TextEncoder().encode(formatSessionLines(userId, sessions)));
    })();
  }, 500);
}

// Fetch the webhook public key once from the admin API. PIPEWAVE_PUBLIC_KEY
// overrides; empty string disables verification (dev only).
let publicKeyB64: string | null = null;
async function loadPublicKey(): Promise<void> {
  if (process.env.PIPEWAVE_PUBLIC_KEY !== undefined) {
    publicKeyB64 = process.env.PIPEWAVE_PUBLIC_KEY || null;
    return;
  }
  try {
    const res = await fetch(`${ADMIN_URL}/api/v1/webhook/public-key`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const body = (await res.json()) as { public_key_in_base64: string };
    publicKeyB64 = body.public_key_in_base64;
    console.log("loaded webhook public key from admin API");
  } catch (err) {
    console.warn(`could not load public key (${String(err)}); signature verification DISABLED (dev only)`);
    publicKeyB64 = null;
  }
}

const app = express();

app.post(
  "/pipewave/callback",
  express.raw({ type: "*/*", limit: "1mb" }),
  async (req: Request, res: Response) => {
    const body = req.body as Buffer;

    // 1. Verify signature (skipped only when no key is configured — dev).
    if (publicKeyB64) {
      const sig = req.header("X-Pipewave-Signature") ?? "";
      if (!verifySignature(publicKeyB64, body, sig)) {
        return res.status(401).json({ error: "bad signature" });
      }
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      return res.status(400).json({ error: "bad envelope" });
    }

    // 1b. Shape guard: reject valid JSON lacking the envelope shape.
    if (
      typeof parsed !== "object" || parsed === null ||
      typeof (parsed as { meta?: unknown }).meta !== "object" ||
      (parsed as { meta?: unknown }).meta === null ||
      typeof (parsed as { meta: Record<string, unknown> }).meta.sent_at !== "number" ||
      typeof (parsed as { meta: Record<string, unknown> }).meta.event_type !== "string"
    ) {
      return res.status(400).json({ error: "bad envelope" });
    }
    const env = parsed as { data: unknown; meta: Meta };

    // 2. Replay protection: reject stale deliveries.
    if (Date.now() - env.meta.sent_at > MAX_SKEW_MS) {
      console.warn(`stale, not process: event=${env.meta.event_type} id=${env.meta.id}`);
      return res.status(200).end();
    }

    console.log(`event=${env.meta.event_type} id=${env.meta.id}`);

    // 3. Dispatch on event type.
    switch (env.meta.event_type) {
      case "inspect_token": {
        const data = env.data as { token?: string };
        const userId = stripBearer(data.token ?? "");
        return res.json({ user_id: userId, is_anonymous: userId === "", metadata: null });
      }

      case "handle_message": {
        const data = env.data as { input_type: string; data: string };
        const inBytes = Buffer.from(data.data, "base64");
        const result = dispatchMessage(data.input_type, inBytes);
        switch (result.kind) {
          case "error":
            // 4xx with {error} is surfaced to the client verbatim as an error frame.
            return res.status(400).json({ error: result.message });
          case "noReply":
            return res.json({ output_type: "", data: "" });
          case "reply":
            if (result.delaySec) await sleep(result.delaySec * 1000);
            return res.json({
              output_type: result.outputType,
              data: Buffer.from(result.data).toString("base64"),
            });
        }
        return; // unreachable; satisfies noImplicitReturns
      }

      case "on_new_connection":
        return res.status(200).end(); // 2xx admits the connection

      case "on_new_connection_established":
      case "on_close_connection": {
        const auth = (env.data as { auth?: { user_id?: string } }).auth;
        scheduleSessionInfoUpdate(auth?.user_id ?? "");
        return res.status(200).end();
      }

      default: // other async lifecycle events: acknowledge receipt
        return res.status(200).end();
    }
  },
);

await loadPublicKey();
startClock(admin, DEFAULT_USER_ID);
app.listen(PORT, () => console.log(`pw-server-hooks backend listening on :${PORT}`));
```

- [ ] **Step 2: Type-check the whole backend**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm build`
Expected: no errors.

- [ ] **Step 3: Run all backend tests**

Run: `cd pw-server-example/02-hooks-demo/backend && pnpm test`
Expected: verify (3) + handlers (8) + session (4) tests pass.

- [ ] **Step 4: Commit**

```bash
git add pw-server-example/02-hooks-demo/backend/src/index.ts
git commit -m "feat(hooks-demo): webhook receiver wiring"
```

---

### Task 8: Frontend (copy verbatim, retarget endpoint)

**Files:**
- Create (copy): entire `pw-server-example/02-hooks-demo/frontend/` from `02-hooks-demo/frontend/` (excluding `node_modules`, `dist`).
- Modify: `pw-server-example/02-hooks-demo/frontend/src/PipewaveWrapper.tsx`.

**Interfaces:**
- Produces: a Vite app whose `backendEndpoint` points at the server-mode client listener `localhost:8082`.

- [ ] **Step 1: Copy the frontend tree**

Run:
```bash
cd pw-server-example/02-hooks-demo
rsync -a --exclude node_modules --exclude dist --exclude '*.local' \
  ../../02-hooks-demo/frontend/ ./frontend/
```
Expected: `frontend/src/pages/`, `package.json`, `.npmrc`, `vite.config.ts`, etc. present.

- [ ] **Step 2: Retarget `frontend/src/PipewaveWrapper.tsx`**

Replace its entire contents with:
```tsx
import {
  PipewaveProvider,
  PipewaveModuleConfig,
  PipewaveDebugger,
} from "@pipewave/react";

// Server mode: the browser connects to the pipewave-server container's client
// listener (host port 8082). In embedded mode this pointed at the Go app's
// mounted mux; the client-facing surface is otherwise identical.
const config = new PipewaveModuleConfig({
  backendEndpoint: "localhost:8082",
  enableLongPollingFallback: true,
  insecure: true,
  getAccessToken: async () => "default",
  retry: {
    maxRetry: 5,
    initialRetryDelay: 1000,
    maxRetryDelay: 3000,
  },
});

export default function PipewaveWrapper(props: React.PropsWithChildren) {
  return (
    <PipewaveProvider config={config}>
      <div className="app-layout">
        <PipewaveDebugger layoutMode="docked" />
        <main className="main-content">{props.children}</main>
      </div>
    </PipewaveProvider>
  );
}
```

- [ ] **Step 3: Install and type-check the frontend**

Run: `cd pw-server-example/02-hooks-demo/frontend && pnpm install && pnpm build`
Expected: Vite build succeeds (tsc + bundle), no type errors.

- [ ] **Step 4: Commit**

```bash
git add pw-server-example/02-hooks-demo/frontend
git commit -m "feat(hooks-demo): frontend copied from embedded demo, retargeted to :8082"
```

---

### Task 9: README

**Files:**
- Create: `pw-server-example/02-hooks-demo/README.md`

- [ ] **Step 1: Write `README.md`**

```markdown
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
```

- [ ] **Step 2: Commit**

```bash
git add pw-server-example/02-hooks-demo/README.md
git commit -m "docs(hooks-demo): server-mode README"
```

---

### Task 10: End-to-end smoke verification

**Files:** none (manual verification).

- [ ] **Step 1: Build the image if missing**

Run: `docker image inspect pipewave-server:dev >/dev/null 2>&1 || (cd ../../../pipewave-gopkg && docker build -t pipewave-server:dev .)`
(Path is relative to `pw-server-example/02-hooks-demo/infra`; adjust if run elsewhere.)

- [ ] **Step 2: Start infra**

Run: `cd pw-server-example/02-hooks-demo/infra && docker compose up -d && sleep 8 && curl -sf localhost:8083/healthz`
Expected: `{"healthy":true}`.

- [ ] **Step 3: Start backend, then frontend** (two terminals)

Backend: `cd pw-server-example/02-hooks-demo/backend && pnpm install && pnpm dev` — expect `loaded webhook public key from admin API` then `listening on :9000`.
Frontend: `cd pw-server-example/02-hooks-demo/frontend && pnpm install && pnpm dev`.

- [ ] **Step 4: Browser check**

Open the Vite URL. Verify, mounting each card:
- Echo → `← <text>` appears.
- Request→Ack: `"hi"` → ✓ Ack; `"hello world"` → ✗ Timeout.
- Error card → error line appears.
- Unix Timestamp card → new tick every ~2s.
- Latest Message (session info) → a row appears; open a second browser tab and the table gains a second row.
Backend terminal logs `event=inspect_token`, `event=handle_message`, `event=on_new_connection_established`.

- [ ] **Step 5: Tear down**

Run: `cd pw-server-example/02-hooks-demo/infra && docker compose down -v`

---

## Notes for the executor

- Run every command from the repo root `pipewave-example` unless a step `cd`s elsewhere; paths in steps are repo-root-relative.
- `pnpm install` in backend/frontend generates a `pnpm-lock.yaml` — include it in the relevant commit.
- The frontend depends on the private `@pipewave` Verdaccio registry via the copied `.npmrc`; `pnpm install` must run with network access to it.
