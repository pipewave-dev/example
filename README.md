# Pipewave examples

Small, complete applications for [Pipewave](https://github.com/pipewave-dev/go-pkg), a
real-time messaging stack. Every example has a backend, a browser client and a README.

> **These examples do not authenticate anyone.** The access token is simply the user
> name, so anyone can be anyone. The passwords, secrets and API keys are for local
> development only. Before you use this code, replace the token check with your own.

## Which one to read

| Example | Mode | Teaches |
|---|---|---|
| [go-embedded-example/01-echo](go-embedded-example/01-echo) | Embedded | **Start here with Go.** Connect, send, receive, in React, Vue and plain TypeScript |
| [pw-server-example/01-echo](pw-server-example/01-echo) | Server | **Start here with any other language.** The same app with a Node.js backend and signed webhooks |
| [go-embedded-example/03-simple-chat](go-embedded-example/03-simple-chat) | Embedded | One-to-one chat: sending to another user, delivery ticks, typing hints, replay |
| [go-embedded-example/02-hooks-demo](go-embedded-example/02-hooks-demo) | Embedded | Every React hook, server push, several instances behind nginx |
| [pw-server-example/02-hooks-demo](pw-server-example/02-hooks-demo) | Server | The same demo with webhooks and the admin REST API, plus acknowledged server push |

In **embedded** mode Pipewave is a Go library inside your program. In **server** mode it is
a separate process that calls your backend over HTTP. Browser clients are the same in both.

## Requirements

- Docker with Compose
- Node.js 22 or newer and pnpm
- Go 1.25 or newer, for embedded echo and chat only

## Ports

| Example | Browser connects to | Others | Frontend |
|---|---|---|---|
| Embedded echo | 8080 | 29103 Valkey, 29104 Postgres | 5173 |
| Embedded hooks | 8081 | | 5173 |
| Embedded chat | 8080 | 29105 Valkey, 29106 Postgres | 5173 |
| Server echo | 8080 | 8081 admin API, 9000 backend | 5173 |
| Server hooks | 8082 | 8083 admin API, 9000 backend | 5173 |

Some ports are shared, so stop one example before you start another. When 5173 is taken,
Vite picks the next free port and prints it; the examples accept any `localhost` port.

## Versions

The examples pin exact pre-release versions: `v0.2.0-beta.1` of the Go module and server,
`0.0.2-beta.2` of the npm packages. Upgrade both sides together. Older releases use a
different wire protocol and cannot talk to these.
