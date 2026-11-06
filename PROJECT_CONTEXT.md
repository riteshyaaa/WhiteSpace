# WhiteSpace — Project Context

_Reviewed from the source tree on 5 November 2026. This document describes the implementation that exists today, rather than the generic Turborepo starter README._

## Purpose

WhiteSpace is an in-progress collaborative whiteboard application. A signed-in user can open a numeric room and draw rectangles or circles on a shared HTML canvas. Shapes are broadcast to connected users and saved in PostgreSQL as JSON strings in the `Chat` table so that a room can redraw its prior shapes after reload.

The app calls itself an Excalidraw-like board, but it is a custom canvas implementation; it does not use the Excalidraw package.

## Repository layout

This is a `pnpm` workspace managed by Turborepo and written in TypeScript.

| Path | Role | Notes |
| --- | --- | --- |
| `apps/excalidraw_frontend` | Primary whiteboard UI | Next.js 16 App Router app, React 19, Tailwind CSS 4, Lucide icons. |
| `apps/http-backend` | HTTP API | Express 5 server on port `3001`. Handles users, JWT login, rooms, and chat history. |
| `apps/ws-backend` | Realtime server | `ws` WebSocket server on port `8081`. Persists and broadcasts drawing messages. |
| `apps/web` | Older chat prototype | Next.js app on port `3000` with a bare room join and text-chat UI. It overlaps with the canvas app and is not wired consistently with current auth. |
| `packages/db` | Persistence | Prisma 7 client plus PostgreSQL adapter and schema/migrations. |
| `packages/common` | Shared validation | Zod schemas for signup, signin, and room creation. |
| `packages/backend-common` | Backend configuration | Exports `JWT_SECRET`. |
| `packages/ui` | Shared UI package | Minimal starter components; neither frontend currently depends on it in its app code. |
| `packages/eslint-config`, `packages/typescript-config` | Tooling | Shared lint and TypeScript configuration. |

## Architecture

```mermaid
flowchart LR
  Browser[Whiteboard browser\nNext.js app :3000]
  API[Express HTTP API\n:3001]
  WS[WebSocket server\n:8081]
  DB[(PostgreSQL\nPrisma)]

  Browser -->|signup / signin / history| API
  Browser -->|JWT in query string| WS
  API --> DB
  WS -->|save and broadcast shapes| DB
```

### Main drawing flow

1. The user signs up or signs in through `apps/excalidraw_frontend`.
2. `POST /signin` returns a one-day JWT. The browser stores it in `localStorage` under `token`.
3. The canvas page opens `ws://localhost:8081?token=<JWT>` and sends `join_room` with its room ID.
4. The client retrieves persisted messages with `GET /chat/:roomId`, parses shape payloads, and renders them onto the canvas.
5. On mouse-up, the client serializes a rectangle or circle into a `chat` WebSocket message.
6. The WebSocket server creates a `Chat` record and sends the same message to every connected socket that joined that room.

## Current HTTP API

The HTTP server is hard-coded to port `3001`.

| Endpoint | Auth | Behaviour |
| --- | --- | --- |
| `POST /signup` | No | Validates `name`, `email`, `password`; hashes the password with bcrypt; creates a user. Signup is limited to 20 requests per 15 minutes. |
| `POST /signin` | No | Validates credentials and returns `{ token }` with a one-day JWT. |
| `POST /room` | JWT | Creates a room from `{ name }` and makes the caller its admin. Returns `{ roomId }`. |
| `GET /room/:slug` | JWT | Resolves a room's numeric ID by slug. |
| `GET /chat/:roomId` | JWT | Returns the 50 latest records for a room, ordered newest first. |

The API expects the raw JWT in the `Authorization` header, without a `Bearer` prefix.

## WebSocket protocol

The WebSocket server requires `?token=<JWT>` and normalizes each `roomId` to a string while the connection is active.

| Client message | Required fields | Effect |
| --- | --- | --- |
| `join_room` | `roomId` | Adds the socket to the in-memory room membership list. |
| `leave_room` | `roomId` | Removes the socket from that room. |
| `chat` | `roomId`, `message` | Requires prior `join_room`; persists the message and broadcasts `{ type, roomId, from, message }`. |

For drawings, `message` is a JSON string shaped like:

```ts
{ shape: { type: "rect", x, y, width, height } }
// or
{ shape: { type: "circle", centerX, centerY, radius } }
```

## Database model

Prisma connects to PostgreSQL through `DATABASE_URL`.

```text
User (id, email, password hash, name?, avatar?)
  ├── Room (id: Int, slug, createdAt, adminId)
  └── Chat (id: Int, message, roomId, userId, createdAt)
```

`Room.adminId` and `Chat.roomId` / `Chat.userId` have cascading foreign keys. The drawing history currently shares the general-purpose `Chat.message` field rather than using a dedicated drawing or shape table.

## Primary UI routes

`apps/excalidraw_frontend` is the app to treat as the current user-facing frontend.

| Route | Purpose |
| --- | --- |
| `/` | Marketing landing page for WhiteSpace. |
| `/signup` | Creates an account. |
| `/signin` | Signs in and stores the JWT locally. |
| `/canvas/:roomId` | Authenticated collaborative canvas. Draws rectangles and circles. |

The frontend has no interface to create, list, invite users to, or select rooms. A room must currently be created through the HTTP API, then opened directly at `/canvas/<numeric-room-id>`.

## Configuration and local development

Environment values used by the code:

| Variable | Used by | Default / requirement |
| --- | --- | --- |
| `DATABASE_URL` | Prisma and both backend services | Required PostgreSQL connection string. |
| `JWT_SECRET` | HTTP and WebSocket servers | Falls back to `1234`; configure a real shared value for any non-local use. |
| `FRONTEND_URL` | HTTP API CORS | Defaults to `http://localhost:3000`. |
| `NEXT_PUBLIC_BACKEND_URL` | Both frontend apps | Defaults to `http://localhost:3001`. |
| `NEXT_PUBLIC_WS_URL` | Both frontend apps | Defaults to `ws://localhost:8081`. |

Root commands are `pnpm dev`, `pnpm build`, `pnpm lint`, and `pnpm check-types`. The database package contains the Prisma schema and migrations, but its manifest does not currently declare a `db:generate` script even though `turbo.json` references that task. Confirm the intended Prisma generation and migration command before relying on `pnpm dev` from a fresh checkout.

Both Next.js apps default to port `3000`; starting the whole workspace will therefore create a port conflict. For current feature work, target `excalidraw_frontend` explicitly and start the API and WebSocket services separately.

## Current implementation boundaries

- Drawing support is limited to rectangles and circles. There is no selection, moving, deletion, text, freehand drawing, color picker, undo/redo, cursor presence, or room permissions UI.
- The realtime service stores active room membership only in memory. Restarting it disconnects users and loses membership state.
- WebSocket room membership does not validate that a joined room exists or that the user is allowed to access it. Persistence will fail for an invalid foreign-key room when a message is saved.
- The canvas sends the JWT in the WebSocket URL, which can expose the token in request and proxy logs.
- `/room/:slug` and `/chat/:roomId` require authorization. The older `apps/web` prototype calls both without forwarding the token, so its room lookup and chat-history flow will currently receive authorization failures.
- The backend returns chat history newest first. The canvas replays that array as received, so overlapping saved shapes render in reverse chronological layer order.
- Existing READMEs are starter templates and do not document this product or its setup. There is no checked-in environment template and no usable automated test suite in the package scripts.

## Recommended ownership for future tasks

| Area | Main files |
| --- | --- |
| Landing page and auth experience | `apps/excalidraw_frontend/app`, `components/AuthPage.tsx` |
| Canvas tools and rendering | `apps/excalidraw_frontend/components/Canvas.tsx`, `draw/index.ts`, `context/ToolContext.tsx` |
| API contracts and authentication | `apps/http-backend/src/index.ts`, `middleware.ts`, `packages/common/src/types.ts` |
| Realtime protocol | `apps/ws-backend/src/index.ts` |
| Schema and migrations | `packages/db/prisma/schema.prisma`, `packages/db/prisma/migrations` |
| Earlier chat prototype | `apps/web` |

