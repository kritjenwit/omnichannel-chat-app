# Omnichannel Chat App

A minimal backend for omnichannel chat built with Bun + Hono and TypeScript. The service receives platform webhooks (example: LINE), persists conversations/messages to Postgres via Drizzle ORM, and broadcasts updates to connected clients over a WebSocket event bus.

## What this repo contains

- HTTP webhook receivers and REST routes: `src/routes/v1`
- WebSocket event bus implementation: `src/libs/ws-event-bus.ts` and `src/websocket`
- Drizzle ORM schema: `src/db/schema`
- App entry: `src/index.ts` (exports `fetch`, `port`, `websocket` for Bun)

## Quick start (dev)

Prerequisites

- Bun installed: https://bun.sh/
- Postgres database

Example environment (copy into `.env` file or export variables):

```env
PORT=3000
DATABASE_URL=postgres://user:password@localhost:5432/omnichannel
WS_URL=ws://localhost:3000/ws
LINE_ACCESS_TOKEN=your_line_access_token_here
LINE_API_URL=https://api.line.me
```

Start dev server (watch mode):

```bash
bun run --watch src/index.ts
```

The application will listen on `PORT` (default 3000).

## Environment variables used

- `PORT` - HTTP + WS port (default: 3000)
- `DATABASE_URL` - Postgres connection string
- `WS_URL` - optional client-facing WS URL
- `LINE_ACCESS_TOKEN` - LINE channel access token (used when sending messages)
- `LINE_API_URL` - Base URL for the LINE API (typically `https://api.line.me`)

## API Endpoints (examples)

1) POST /webhook/line

Receives LINE webhook payloads. Validates with Zod. Minimal expected shape:

```json
{
  "destination": "...",
  "events": [
    {
      "type": "message",
      "message": { "type": "text", "id": "123", "text": "hello" },
      "source": { "type": "user", "userId": "Uxxx" }
    }
  ]
}
```

2) GET /messages/conversations/history

Returns a list of conversations with last-message metadata for UI lists.

3) GET /messages/chats/history

Returns grouped chat messages keyed by conversation UUID.

4) POST /messages/chats/send

Used to post an outgoing message for a conversation. Validated with Zod (`src/routes/v1/messages/validator.ts`). Example:

```json
{
  "message": { "type": "text", "text": "Hello from agent" },
  "source": { "userId": "agent-1" },
  "target": { "conversationId": "<conversation-uuid>" }
}
```

On success the server persists the message, returns the updated chat history and attempts to deliver the message to the platform (LINE) using `LINE_ACCESS_TOKEN`.

## WebSocket usage

Open a WebSocket to `/ws`. Messages follow a small event envelope:

Inbound/outbound envelope

```json
{ "event": "event.name", "payload": { /* any */ }, "requestId": "optional-id" }
```

Example: a simple browser client

```js
const ws = new WebSocket('ws://localhost:3000/ws');

ws.addEventListener('open', () => {
  console.log('connected');
});

ws.addEventListener('message', (ev) => {
  try {
    const msg = JSON.parse(ev.data);
    console.log('event', msg.event, msg.payload);
  } catch (e) {
    console.error('bad message', e);
  }
});

// send a custom event (server may or may not have a handler)
ws.send(JSON.stringify({ event: 'client.ping', payload: { time: Date.now() } }));
```

Server-side `sv.message.send` is used in the code to broadcast chat updates and is rebroadcast by the WS handler to clients as `chat.message`.

## Database & migrations

Schema is defined using Drizzle in `src/db/schema`. Use `drizzle-kit` to generate and run migrations:

```bash
npx drizzle-kit generate
npx drizzle-kit migrate
```

The schema includes tables for `channels`, `contacts`, `conversations`, and `messages` and uses Postgres enums for platform, direction, and message status.

## Scripts (from package.json)

- `start` / `dev` - `bun run --watch src/index.ts`
- `build` - `bun build src/index.ts --outdir=dist --target=bun --minify`
- `lint` / `format` - biome commands wrapped with `bunx`
- `db:gen` / `db:migrate` - drizzle-kit commands

## Development notes

- This project is Bun-first (ESM). If running under Node, ensure appropriate compatibility layers.
- WebSocket connections are stored in-memory in `WsEventBus`. For multi-instance deployments use a shared pub/sub (Redis, NATS, etc.).
- Error handling: external provider (LINE) failures return 502 for delivery errors and are logged server-side.

## Next steps / suggestions

- Add authentication for REST endpoints (API keys / JWT)
- Add integration tests for webhook and messages flows
- Extract WebSocket connection manager to use a shared pub/sub for scaling

## Contributing

PRs welcome. Add tests and update the README when you change public endpoints or message shapes.

## License

No license file is included. Add `LICENSE` if you plan to open-source this repository.
