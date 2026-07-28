# Docker + Nginx Load Balancer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Containerize the backend, add nginx as a round-robin load balancer fronting 3 backend instances, and refactor hardcoded config to environment variables — with an `IS_ACTOR` flag controlling which single instance runs the broadcaster goroutines.

**Architecture:** Nginx listens on port 80, proxies `/pipewave` (WebSocket) round-robin to 3 backend containers sharing Valkey (pub/sub) and Postgres. Only the instance with `IS_ACTOR=true` calls `StartBroadcasters()`; the other two only handle connections and incoming messages. Cross-instance message delivery is handled by Valkey pub/sub, which is what this test setup verifies.

**Tech Stack:** Go 1.25, Docker multi-stage build, nginx:alpine, docker compose v2, Valkey, PostgreSQL 16

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Modify | `main.go` | Read all config from env vars; conditionally call `StartBroadcasters()` based on `IS_ACTOR` |
| Create | `Dockerfile` | Multi-stage Go build → minimal alpine runtime image |
| Create | `.docker/nginx/nginx.conf` | nginx upstream + WebSocket proxy config |
| Modify | `docker-compose.yml` | Add nginx service + 3 backend services with env vars; keep valkey & postgres |

---

### Task 1: Refactor `main.go` — env-var config + IS_ACTOR

**Files:**
- Modify: `main.go`

- [ ] **Step 1: Add `strconv` and `os` imports to `main.go`**

`os` is already imported. Add `strconv`:

```go
import (
    "context"
    "fmt"
    "net/http"
    "os"
    "os/signal"
    "strconv"
    "strings"
    "syscall"
    "time"

    pipewave "github.com/pipewave-dev/go-pkg"
    ddbRepo "github.com/pipewave-dev/go-pkg/core/repository/impl-postgres"
    configprovider "github.com/pipewave-dev/go-pkg/provider/config-provider"
    pubsubprovider "github.com/pipewave-dev/go-pkg/provider/pubsub"
    queueprovider "github.com/pipewave-dev/go-pkg/provider/queue"

    handlemsg "hooksdemo/handle-msg"
)
```

- [ ] **Step 2: Replace the `main()` body to conditionally call `StartBroadcasters()`**

Replace the lines that call `handler.StartBroadcasters()` unconditionally:

```go
func main() {
    pw := pipewave.NewPipewave(pipewave.PipewaveConfig{
        ConfigStore:       getConfig(),
        RepositoryFactory: ddbRepo.NewPostgresRepo,
        QueueFactory:      queueprovider.QueueValkey,
        PubsubFactory:     pubsubprovider.PubsubValkey,
    })

    handler := handlemsg.New(pw)

    pw.SetFns(&pipewave.FunctionStore{
        InspectToken:      inspectToken,
        HandleMessage:     handler,
        OnNewConnection:   nil,
        OnCloseConnection: nil,
    })

    if os.Getenv("IS_ACTOR") == "true" {
        fmt.Println("IS_ACTOR=true: starting broadcasters")
        handler.StartBroadcasters()
    } else {
        fmt.Println("IS_ACTOR=false: broadcaster disabled on this instance")
    }

    server := &http.Server{
        Addr:    ":8080",
        Handler: http.StripPrefix("/pipewave", pw.Mux()),
    }

    go func() {
        fmt.Println("Starting server on :8080")
        if err := server.ListenAndServe(); err != nil {
            fmt.Fprintln(os.Stderr, err.Error())
        }
    }()

    signalChan := make(chan os.Signal, 1)
    signal.Notify(signalChan, os.Interrupt, syscall.SIGTERM)
    <-signalChan
    fmt.Println("Shutting down server...")
    pw.Shutdown()
}
```

- [ ] **Step 3: Replace `getConfig()` to read from environment variables**

Replace the entire `getConfig()` function:

```go
func getConfig() configprovider.ConfigStore {
    podName := envOr("POD_NAME", "pod-1")

    valkeyAddr := envOr("VALKEY_ADDR", "localhost:6379")
    valkeyPassword := envOr("VALKEY_PASSWORD", "veryStrongP@ssw0rd")

    postgresHost := envOr("POSTGRES_HOST", "localhost")
    postgresPort := envIntOr("POSTGRES_PORT", 29102)
    postgresUser := envOr("POSTGRES_USER", "postgres")
    postgresPassword := envOr("POSTGRES_PASSWORD", "postgres")
    postgresDB := envOr("POSTGRES_DB", "postgres")

    return configprovider.FromGoStruct(
        pipewave.ConfigEnv{
            Env:     "echo-demo",
            PodName: podName,
            PingChecker: configprovider.PingCheckerT{
                PingIdleAfter: 15 * time.Second,
                PongTimeout:   3 * time.Second,
            },
            ActiveConnection: configprovider.ActiveConnectionT{
                HeartbeatCutoff: time.Minute * 2,
                PendingMsgTTL:   time.Minute * 2,
            },
            WorkerPool: configprovider.WorkerPoolT{
                Buffer:         100,
                UpperThreshold: 80,
                LowerThreshold: 20,
            },
            RateLimiter: configprovider.RateLimiterT{
                UserRate:       100,
                UserBurst:      200,
                AnonymousRate:  10,
                AnonymousBurst: 20,
            },
            TraceIDHeader: "X-Trace-ID",
            IpHeader:      "X-Real-IP",
            Cors: configprovider.CorsConfig{
                Enabled:        true,
                ExactlyOrigins: []string{},
                RegexOrigins:   []string{`^(https?://)?localhost(:\d+)?/?$`},
            },
            Otel: configprovider.OtelT{
                Enabled: false,
            },
            Valkey: configprovider.ValkeyT{
                PrimaryAddress: valkeyAddr,
                ReplicaAddress: valkeyAddr,
                Password:       valkeyPassword,
                DatabaseIdx:    0,
            },
            Postgres: configprovider.PostgresT{
                CreateTables: true,
                Host:         postgresHost,
                Port:         postgresPort,
                DBName:       postgresDB,
                User:         postgresUser,
                Password:     postgresPassword,
                SSLMode:      "disable",
                MaxConns:     15,
                MinConns:     1,
            },
        },
    )
}

func envOr(key, fallback string) string {
    if v := os.Getenv(key); v != "" {
        return v
    }
    return fallback
}

func envIntOr(key string, fallback int) int {
    if v := os.Getenv(key); v != "" {
        if n, err := strconv.Atoi(v); err == nil {
            return n
        }
    }
    return fallback
}
```

- [ ] **Step 4: Verify it compiles locally**

```bash
cd /path/to/02-hooks-demo/backend
go build ./...
```

Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add main.go
git commit -m "refactor: read config from env vars, add IS_ACTOR flag for broadcaster"
```

---

### Task 2: Create `Dockerfile` (multi-stage)

**Files:**
- Create: `Dockerfile`

- [ ] **Step 1: Create the Dockerfile**

```dockerfile
# syntax=docker/dockerfile:1
FROM golang:1.25-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o server .

FROM alpine:3.21
RUN apk add --no-cache ca-certificates tzdata
WORKDIR /app
COPY --from=builder /app/server ./server
EXPOSE 8080
CMD ["./server"]
```

- [ ] **Step 2: Verify the image builds**

```bash
docker build -t hooksdemo-backend:local .
```

Expected: image builds successfully, final layer is alpine (~20MB).

- [ ] **Step 3: Smoke-test the binary starts (without deps, just check startup crash)**

```bash
docker run --rm hooksdemo-backend:local ./server 2>&1 | head -5
```

Expected: prints something like "Starting server on :8080" or a connection-refused error to Valkey/Postgres — **not** a Go panic or missing binary error.

- [ ] **Step 4: Commit**

```bash
git add Dockerfile
git commit -m "build: add multi-stage Dockerfile for backend"
```

---

### Task 3: Create nginx config for WebSocket load balancing

**Files:**
- Create: `.docker/nginx/nginx.conf`

- [ ] **Step 1: Create the nginx config**

```bash
mkdir -p .docker/nginx
```

```nginx
upstream backend {
    server backend-1:8080;
    server backend-2:8080;
    server backend-3:8080;
}

server {
    listen 80;

    location /pipewave {
        proxy_pass http://backend;

        # WebSocket upgrade
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        # Forward real client IP (used by pipewave IpHeader config)
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;

        # Keep WebSocket connections alive
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
```

Save to `.docker/nginx/nginx.conf`.

- [ ] **Step 2: Commit**

```bash
git add .docker/nginx/nginx.conf
git commit -m "infra: add nginx config for WebSocket round-robin load balancing"
```

---

### Task 4: Update `docker-compose.yml` with nginx + 3 backend instances

**Files:**
- Modify: `docker-compose.yml`

- [ ] **Step 1: Replace the full `docker-compose.yml`**

```yaml
services:
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
    volumes:
      - ./.docker/nginx/nginx.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - backend-1
      - backend-2
      - backend-3
    networks:
      - pw-hooks-demo

  backend-1:
    build:
      context: .
      dockerfile: Dockerfile
    environment:
      POD_NAME: pod-1
      IS_ACTOR: "true"
      VALKEY_ADDR: valkey:6379
      VALKEY_PASSWORD: veryStrongP@ssw0rd
      POSTGRES_HOST: postgres
      POSTGRES_PORT: "5432"
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
    depends_on:
      - valkey
      - postgres
    networks:
      - pw-hooks-demo

  backend-2:
    build:
      context: .
      dockerfile: Dockerfile
    environment:
      POD_NAME: pod-2
      IS_ACTOR: "false"
      VALKEY_ADDR: valkey:6379
      VALKEY_PASSWORD: veryStrongP@ssw0rd
      POSTGRES_HOST: postgres
      POSTGRES_PORT: "5432"
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
    depends_on:
      - valkey
      - postgres
    networks:
      - pw-hooks-demo

  backend-3:
    build:
      context: .
      dockerfile: Dockerfile
    environment:
      POD_NAME: pod-3
      IS_ACTOR: "false"
      VALKEY_ADDR: valkey:6379
      VALKEY_PASSWORD: veryStrongP@ssw0rd
      POSTGRES_HOST: postgres
      POSTGRES_PORT: "5432"
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
    depends_on:
      - valkey
      - postgres
    networks:
      - pw-hooks-demo

  valkey:
    build:
      context: ./.docker/valkey
      dockerfile: Dockerfile
    ports:
      - "29100:6379"
    command: valkey-server /usr/local/etc/valkey/valkey.conf
    networks:
      - pw-hooks-demo

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: postgres
    ports:
      - "29102:5432"
    volumes:
      - ./tmp/postgres-data:/var/lib/postgresql/data
    networks:
      - pw-hooks-demo

networks:
  pw-hooks-demo:
    driver: bridge
```

- [ ] **Step 2: Bring everything up**

```bash
docker compose up --build
```

Expected output includes:
- `backend-1` logs: `IS_ACTOR=true: starting broadcasters`
- `backend-2` logs: `IS_ACTOR=false: broadcaster disabled on this instance`
- `backend-3` logs: `IS_ACTOR=false: broadcaster disabled on this instance`
- All three backends log: `Starting server on :8080`
- nginx starts with no errors

- [ ] **Step 3: Verify nginx routes to all 3 backends**

In a separate terminal, make 6 WebSocket-upgrade requests and check which backend responds. Since this is a WebSocket app, a simple health check via curl is enough to confirm routing is alive:

```bash
for i in $(seq 1 6); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "Connection: Upgrade" \
    -H "Upgrade: websocket" \
    http://localhost/pipewave/ws 2>&1 || echo "conn attempt $i done"
done
```

Expected: nginx forwards traffic (you'll see log lines from all 3 backends across 6 attempts).

Alternatively, check backend logs:
```bash
docker compose logs backend-1 backend-2 backend-3 | grep -E "Starting|IS_ACTOR"
```

- [ ] **Step 4: Verify pubsub cross-instance delivery**

Connect two WebSocket clients via the frontend (or wscat), deliberately land them on different backend instances. The actor (backend-1) broadcasts MEM_INFO every 5s and CAT_FACT every 10s — both clients should receive these even if they are connected to non-actor instances.

```bash
# If wscat is available:
wscat -c "ws://localhost/pipewave/ws?token=alice"
# In another terminal:
wscat -c "ws://localhost/pipewave/ws?token=bob"
# Both should receive MEM_INFO and CAT_FACT messages from backend-1 via Valkey pubsub
```

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml
git commit -m "infra: docker compose with nginx LB + 3 backend instances + IS_ACTOR pattern"
```
