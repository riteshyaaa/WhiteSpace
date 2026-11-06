# WhiteSpace

WhiteSpace is a collaborative online whiteboard built with Next.js, Express, WebSockets, Prisma, and PostgreSQL. Signed-in users can join a board room, draw rectangles and circles on a shared canvas, and see new shapes appear for other connected users in real time.

> WhiteSpace is currently an early implementation. It uses a custom HTML canvas renderer and does not depend on the Excalidraw library.

## Features

- Account signup and sign-in with bcrypt password hashing and JWT authentication
- Persistent board rooms backed by PostgreSQL
- Realtime shape broadcast through WebSockets
- Persisted drawing history that reloads with the board
- Rectangle and circle drawing tools
- Shared TypeScript, validation, database, linting, and UI packages in a `pnpm` workspace

## Architecture

```mermaid
flowchart LR
  Client[Next.js whiteboard\napps/excalidraw_frontend]
  API[Express API\nport 3001]
  Realtime[WebSocket server\nport 8081]
  Database[(PostgreSQL)]

  Client -->|signup, signin, history| API
  Client -->|authenticated drawing events| Realtime
  API --> Database
  Realtime --> Database
```

## Repository structure

| Path | Description |
| --- | --- |
| `apps/excalidraw_frontend` | Current user-facing Next.js whiteboard application. |
| `apps/http-backend` | Express API for authentication, rooms, and persisted message history. |
| `apps/ws-backend` | WebSocket service for room membership and realtime events. |
| `apps/web` | Earlier text-chat prototype. It is separate from the main canvas app. |
| `packages/db` | Prisma schema, migrations, and PostgreSQL client. |
| `packages/common` | Shared Zod request-validation schemas. |
| `packages/backend-common` | Shared backend configuration, including `JWT_SECRET`. |
| `packages/ui` | Small shared React component library. |

## Prerequisites

- Node.js 20.12 or later
- pnpm 10
- PostgreSQL

Install pnpm if needed:

```bash
corepack enable
corepack prepare pnpm@10.27.0 --activate
```

## Local setup

Install workspace dependencies:

```bash
pnpm install
```

Copy the root environment template once, then edit the database credentials and JWT secret:

```powershell
Copy-Item .env.example .env
```

The workspace services and Prisma configuration read this root `.env`; no per-app environment files are needed. Keep the same `JWT_SECRET` for both backend services.

Make sure PostgreSQL is running and the account in `DATABASE_URL` can create databases (`CREATEDB`). The database name in that URL can be `whitespace` or another name you choose; `pnpm dev` creates it when missing, generates the Prisma client, applies pending migrations, builds the database package, and starts the three WhiteSpace services. Each service loads the same root `.env` automatically:

```bash
pnpm dev
```

Open the whiteboard at `http://localhost:3000`. The HTTP API listens on port `3001`, and realtime events use port `8081`.

The frontend defaults to `http://localhost:3001` for the API and `ws://localhost:8081` for realtime events. Override either when needed:

```bash
NEXT_PUBLIC_BACKEND_URL="https://api.example.com"
NEXT_PUBLIC_WS_URL="wss://ws.example.com"
```

Both Next.js applications use port `3000` by default. Run `excalidraw_frontend` for the whiteboard and start `apps/web` only after assigning it a different port.

## Using a board

1. Open `http://localhost:3000` and create an account.
2. Sign in. The browser stores the returned JWT in `localStorage`.
3. Create a room through the API, then open `/canvas/<roomId>`.

Example room request:

```bash
curl -X POST http://localhost:3001/room \
  -H "Authorization: YOUR_JWT" \
  -H "Content-Type: application/json" \
  -d '{"name":"product-planning"}'
```

The response contains `roomId`. For example, if it returns `{"roomId": 12}`, open `http://localhost:3000/canvas/12`.

Room creation has no UI yet; it must currently be done through the API. Open the same canvas URL in another signed-in browser session to collaborate.

## HTTP API

The API expects the raw JWT in the `Authorization` header. Do not add a `Bearer` prefix.

| Method and path | Authentication | Description |
| --- | --- | --- |
| `POST /signup` | No | Creates a user from `name`, `email`, and `password`. |
| `POST /signin` | No | Returns a JWT for valid `email` and `password`. |
| `POST /room` | JWT | Creates a room from `{ "name": "..." }`. |
| `GET /room/:slug` | JWT | Looks up a room's numeric ID by slug. |
| `GET /chat/:roomId` | JWT | Returns the latest 50 saved messages for a room. |

Signup accepts at most 20 requests per 15-minute window.

## WebSocket messages

Connect to `ws://localhost:8081?token=YOUR_JWT`, then join a room before drawing:

```json
{ "type": "join_room", "roomId": "12" }
```

The client sends drawings using `chat` messages. The `message` field contains a serialized shape:

```json
{
  "type": "chat",
  "roomId": "12",
  "message": "{\"shape\":{\"type\":\"rect\",\"x\":20,\"y\":20,\"width\":160,\"height\":100}}"
}
```

Supported shape types are `rect` and `circle`. The WebSocket server saves messages in PostgreSQL, then broadcasts them to connected users who joined the same room.

## Useful commands

```bash
# Build all packages and apps
pnpm build

# Run the configured lint tasks
pnpm lint

# Run the configured TypeScript checks
pnpm check-types

# Format TypeScript, TSX, and Markdown files
pnpm format
```

## Current limitations

- Board creation, board listing, invitations, and access management do not have frontend screens.
- Drawing supports only rectangles and circles; there is no select, move, delete, freehand, text, color, undo/redo, or cursor-presence tool.
- Active WebSocket room membership is held in memory and is cleared if the realtime service restarts.
- Shape data is stored in the `Chat.message` field as JSON instead of a dedicated shape model.
- Board access is not yet enforced at the WebSocket room-membership layer.
- The WebSocket token is currently passed in the connection URL. Use a secure deployment design before exposing the service publicly.
- There is no automated test suite configured yet.

## Additional project notes

See [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) for a fuller implementation map, database model, and task-oriented file guide.
