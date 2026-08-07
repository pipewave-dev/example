
# Echo example

A minimal Pipewave app: the frontend sends an `ECHO_REQ` message, the Go backend
replies with `ECHO_RES`.

The same app is implemented three times, once per frontend SDK, so you can
compare the adapters side by side:

| Folder | SDK package | Entry point |
| --- | --- | --- |
| [`frontend-react/`](./frontend-react) | `@pipewave/react` | `src/PipewaveWrapper.tsx` (`<PipewaveProvider>`) |
| [`frontend-vue/`](./frontend-vue) | `@pipewave/vue` | `src/main.ts` (`createPipewavePlugin`) |
| [`frontend-vanilla/`](./frontend-vanilla) | `@pipewave/vanilla` | `src/pipewave.ts` (`createPipewave`) |

All three talk to the same backend, so you only need to run the backend once.

# How to run example
- Run backend. Ensure port 8080, 29103 and 29104 is idle
```sh
cd ./backend
docker compose up -d
go run .
```
- Run a frontend. Pick whichever SDK you want to try:
```sh
cd ./frontend-react    # or ./frontend-vue, ./frontend-vanilla
pnpm install
pnpm dev
```

> The `@pipewave/*` packages are hosted on the internal Verdaccio registry.
> Each frontend ships a `.npmrc` pointing `@pipewave` at it — keep that file, or
> `pnpm` will look the packages up on npmjs.org and fail.

## How the three SDKs differ

**React** — wrap the tree in `<PipewaveProvider>`, then call hooks:
```tsx
const { status, isConnected } = usePipewaveConnectionInfo();
usePipewaveMessage("ECHO_RES", async (data) => { /* ... */ });
```

**Vue** — install the plugin on the app, then call composables. They return
refs, so templates unwrap them automatically:
```ts
app.use(createPipewavePlugin(config))
// in a component:
const { status, isConnected } = usePipewaveConnectionInfo()
usePipewaveMessage('ECHO_RES', async (data) => { /* ... */ })
```

**Vanilla** — no provider and no reactivity. You create one client, subscribe
with plain callbacks, and update the DOM yourself:
```ts
const pipewave = createPipewave(config)
pipewave.onMessage('ECHO_RES', async (data) => { /* ... */ })
pipewave.connect()
```
Note that the vanilla client has no reactive `status`. Call `getStatus()` from
the connection lifecycle callbacks (`onOpen` / `onClose` / `onConnectionError` /
`onMaxRetry`) to keep the UI in sync — see `src/EchoApp.ts`.
