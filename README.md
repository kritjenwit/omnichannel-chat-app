# Omnichannel Chat App

A small backend service (Bun + Hono) providing webhook receivers, REST endpoints and a WebSocket event bus for omnichannel chat (example: LINE integration). Uses Postgres with Drizzle ORM for persistence.

## Highlights

- Built with Bun and Hono (TypeScript, ESM)
- WebSocket event bus with typed events (see `src/libs/ws-event-bus.ts`)
- Line webhook receiver and message send flow
- Drizzle ORM schema located at `src/db/schema`
- Lightweight, focused on ingesting platform webhooks, storing messages, and broadcasting events to connected clients

## Repository layout

- `src/` - application source
  - `index.ts` - Hono app entry (exports `fetch`, `port`, `websocket` for Bun)
  - `routes/v1/` - HTTP routes (`/webhook`, `/messages`)
  - `websocket/` - websocket route wiring using a `WsEventBus`
  - `db/` - Drizzle database client and schema
  - `libs/ws-event-bus.ts` - reusable WS event bus implementation

- `package.json` - scripts (uses Bun tooling and drizzle-kit for migrations)
- `drizzle/` - SQL snapshots and migration metadata

## Quick start

Requirements

- Bun (tested with Bun runtime)
- Postgres database accessible via `DATABASE_URL`

Install and run (example using Bun)

```bash
# install dependencies (if required for your environment)
# with Bun, running is typically enough; if you use npm/yarn, adapt accordingly

# Start dev server (auto-reload)
bun run --watch src/index.ts
```

The server listens on the port defined by `PORT` (default: `3000`).

## Environment variables

Set these in your environment (or use a .env loader in your deployment):

- `PORT` - port for the HTTP server (defaults to `3000`)
- `DATABASE_URL` - Postgres connection string used by Drizzle
- `WS_URL` - optional websocket URL used by clients (the app exposes `/ws` endpoint)
- `LINE_ACCESS_TOKEN` - (optional) token for sending messages to LINE
- `LINE_API_URL` - base URL for LINE API (used by webhook flow)

## API

All API endpoints are under `/` (see `src/index.ts`). Important ones:

- POST /webhook/line
  - Receives LINE webhook events. Validates JSON shape and will create contacts/conversations/messages in the DB.
  - Expected payload shape (simplified):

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

- GET /messages/conversations/history
  - Returns list of conversations with last message metadata.

- GET /messages/chats/history
  - Returns grouped chat messages by conversation id.

- POST /messages/chats/send
  - Validated body shape (see `src/routes/v1/messages/validator.ts`) and writes an outgoing message and attempts to push via LINE API.
  - Example payload:

```json
{
  "message": { "type": "text", "text": "Hello from agent" },
  "source": { "userId": "agent-1" },
  "target": { "conversationId": "<conversation-uuid>" }
}
```

## WebSocket

Connect to `/ws` to open a WebSocket handshake. The project exposes a typed event bus with helpers for sending and broadcasting messages.

Message format (inbound/outbound):

```json
{ "event": "event.name", "payload": { /* arbitrary */ }, "requestId": "optional" }
```

Built-in events

- `server.open`, `server.error`, `server.health` - internal health and lifecycle events
- `sv.message.send` - server-side broadcast example; handled in `src/websocket/index.ts` and rebroadcasts as `chat.message`

See `src/libs/ws-event-bus.ts` for the full event contract and helper methods.

## Database / Migrations

The schema is defined with Drizzle in `src/db/schema/*.ts`. Use `drizzle-kit` for migrations:

```bash
npx drizzle-kit generate   # generate migration from schema
npx drizzle-kit migrate    # apply pending migrations
```

The code expects a Postgres DB and uses enums and timestamp helpers (see `src/db/schema/*`).

## Scripts

- `bun run --watch src/index.ts` (or `npm run dev` if mapped) — start dev server with watch
- `bun build src/index.ts` — build for production
- `bun test` — run tests (if any)
- `npx drizzle-kit generate` / `npx drizzle-kit migrate` — DB generation & migration

See `package.json` for exact scripts.

## Development notes & tips

- The project is ESM + Bun-first. If you run under node, ensure TypeScript and runtime compatibility.
- WebSocket connections are tracked in-memory by the `WsEventBus`. For horizontal scaling, replace with a pub/sub layer.
- Message publishing to LINE is implemented with `axios` and expects `LINE_ACCESS_TOKEN` and `LINE_API_URL` to be configured.

## Next steps / improvements

- Add authentication/authorization for API endpoints
- Move websocket connection registry to a shared pub/sub for multi-instance deployments
- Add tests for API routes and WS event handlers

## License

This repo doesn't include a license file. Add one if you plan to open-source it.
# omnichannel-chat-app

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run index.ts
```

This project was created using `bun init` in bun v1.3.0. [Bun](https://bun.com) is a fast all-in-one JavaScript runtime.
