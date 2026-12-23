# Echo, embedded in Go

The smallest complete Pipewave application. The browser sends `ECHO_REQ`, the Go backend
replies with `ECHO_RES`. There is one backend and three clients to compare:

| Folder | Package | Look at |
|---|---|---|
| [backend](backend) | `github.com/pipewave-dev/go-pkg` | `main.go`, `handler.go` |
| [frontend-react](frontend-react) | `@pipewave/react` | `src/PipewaveWrapper.tsx`, `src/EchoApp.tsx` |
| [frontend-vue](frontend-vue) | `@pipewave/vue` | `src/main.ts`, `src/components/EchoApp.vue` |
| [frontend-vanilla](frontend-vanilla) | `@pipewave/vanilla` | `src/pipewave.ts`, `src/EchoApp.ts` |

## Run

Ports 8080, 29103 and 29104 must be free.

```sh
cd backend
docker compose up -d --wait   # Postgres and Valkey
go run .
```

In a second terminal:

```sh
cd frontend-react             # or frontend-vue, frontend-vanilla
pnpm install
pnpm dev
```

Open the printed URL, type a message and press Enter. You see `Got [hello] at 09:05:03`.

The token is the user name. This is not authentication: see `inspectToken` in `main.go`.

## Older React versions

`@pipewave/react` works with React 17 or newer. To try React 18:

```sh
cd frontend-react
pnpm add react@18 react-dom@18
pnpm add -D @types/react@18 @types/react-dom@18
```

React 17 also needs `ReactDOM.render` instead of `createRoot` in `src/main.tsx`.

## Stop

Press Ctrl+C in both terminals, then run `docker compose down` in `backend`.
