# WhiteSpace developer guide

[Back to WhiteSpace](../README.md)

## Features

- Sign up with an email and password and start drawing immediately.
- Create named rooms and browse rooms you belong to.
- Invite people as editors or viewers, manage room membership, and revoke invitations.
- Draw rectangles, ellipses, diamonds, database cylinders, lines, arrows, freehand strokes, and text.
- Drag a line or arrow between component edges. Aligned connections stay straight when clear. Offset connections use rounded bends, and blocked paths try to detour around shapes. Endpoints remain where you place them.
- With Select, drag a corner to resize a shape or text, or drag a connector endpoint. Press Escape to cancel.
- Select and move shapes, multi-select with a marquee or Shift-click, and cycle through overlapping shapes.
- Choose a stroke color, delete selected shapes, and use undo and redo.
- Pan the board and zoom with the toolbar, a trackpad or mouse wheel, or a two-finger touch gesture.
- Persist shapes in PostgreSQL and send room edits and cursor positions to connected members in real time.

## User workflow

1. Create an account or sign in.
2. From Rooms, click WhiteSpace to open your personal board or Back to board to return to the previous canvas. By default, WhiteSpace opens your personal room; use **Rooms** to browse your rooms or create another named room.
3. In a room, choose a drawing tool and click or drag on the board. Use the selection tool to move shapes or select multiple shapes.
4. Room owners can open room access settings to invite members, update editor/viewer roles, and remove members. Invitations are single-use, expire after seven days, and are tied to the invitee's email address.
5. Changes are persisted and broadcast to room members over the WebSocket connection.

## Architecture

```mermaid
flowchart LR
    Browser[Browser] --> Frontend[Next.js frontend]
    Frontend -->|HTTP requests with JWT| API[Express HTTP API]
    Frontend -->|WebSocket connection with JWT| Realtime[WebSocket server]
    API -->|Prisma| DB[(PostgreSQL)]
    Realtime -->|Prisma| DB
    Contracts[Shared Zod schemas and message types] -.-> Frontend
    Contracts -.-> API
    Contracts -.-> Realtime
```

- The frontend handles authentication screens, room dashboards, invitations, and canvas input/rendering.
- The HTTP API handles accounts, room lookup and creation, memberships, invitations, and shape history reads.
- The WebSocket server authenticates connections, checks room membership and roles, persists shape operations, and broadcasts updates and cursors.
- `packages/common` contains the Zod schemas shared by the client and both servers. `packages/db` owns the Prisma schema, migrations, and database client.

## Setup

### Requirements

- Node.js **20.12 or later**
- pnpm **10.27.0** (managed through Corepack)
- PostgreSQL running locally or reachable from your machine

Enable Corepack, activate the repository's pnpm version, and install dependencies:

```bash
corepack enable
corepack prepare pnpm@10.27.0 --activate
pnpm install
```

### Configure the root environment

Copy `.env.example` to `.env` in the repository root. All workspace packages use this root environment file.

```bash
cp .env.example .env
```

In PowerShell, use `Copy-Item .env.example .env` instead. Update the PostgreSQL username and password and set a strong `JWT_SECRET`. URL-encode special characters in PostgreSQL credentials, such as `@` as `%40`.

The PostgreSQL server must be running. On first startup, `pnpm dev` checks for the database named in `DATABASE_URL` and creates it if it is missing. The PostgreSQL role must be allowed to connect to the `postgres` database. It needs `CREATEDB` only if the target database is missing. Prisma then applies the checked-in migrations.

Signup requires a unique, valid email format. WhiteSpace skips mailbox verification. Keep invitation links private because anyone with a link can register the invited address if it is unused.

Resend is optional for room invitations. Set `RESEND_API_KEY` to a sending-only Resend key and `RESEND_FROM_EMAIL` to an address on a verified domain. Resend's `onboarding@resend.dev` sender is suitable for initial testing to your own address, but not production.

| Variable | Purpose | Default/example |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL connection used by Prisma and the backends | `postgresql://USER:PASSWORD@localhost:5432/whitespace?schema=public` |
| `JWT_SECRET` | Shared signing secret for HTTP and WebSocket authentication | Replace the example with a long, random secret |
| `FRONTEND_URL` | Primary browser origin and base URL for email links | `http://localhost:3000` |
| `ADDITIONAL_FRONTEND_ORIGINS` | Optional comma-separated exact browser origins for API and WebSocket access | Leave empty locally |
| `NEXT_PUBLIC_BACKEND_URL` | HTTP API base URL used by the frontend | `http://localhost:3001` |
| `NEXT_PUBLIC_WS_URL` | Realtime WebSocket URL used by the frontend | `ws://localhost:8081` |
| `PORT` | HTTP API listening port | `3001` |
| `WS_PORT` | Local WebSocket port. Production prefers Render's `PORT` | `8081` |
| `DIRECT_URL` | Prisma CLI connection for migrations. Falls back to `DATABASE_URL` | Leave empty locally |
| `RESEND_API_KEY` | Private server-side Resend sending key | `re_xxxxxxxxx` |
| `RESEND_FROM_EMAIL` | Sender for invitation emails | `WhiteSpace <onboarding@resend.dev>` for testing; use a verified domain in production |

### Start the application

From the repository root, run:

```bash
pnpm dev
```

The command ensures the database exists, generates the Prisma client, applies migrations, builds the database package, and starts the HTTP API, WebSocket server, and WhiteSpace frontend. Open [http://localhost:3000](http://localhost:3000). Stop the development processes with **Ctrl+C**.

Default local endpoints:

- Frontend: `http://localhost:3000`
- HTTP API: `http://localhost:3001`
- WebSocket server: `ws://localhost:8081`

## Render and Neon

1. Create a dedicated PostgreSQL database in Neon. From **Connect**, copy the pooled and direct connection strings for the **same branch and database**. Keep the TLS options from Neon.
2. Push the repository including [render.yaml](../render.yaml) to GitHub. In Render choose **New → Blueprint**, connect the repo and select the branch containing the Blueprint.
3. Enter the pooled connection as `DATABASE_URL` and the direct connection as `DIRECT_URL` when prompted. Review the three free web services and apply the Blueprint.
4. Check the API logs for successful migrations. Open `/health` on each generated HTTPS domain. These endpoints report process liveness only. Open the frontend, sign up, draw a shape, refresh and check collaboration from another session.

| Service | Configuration |
| --- | --- |
| `whitespace-api` | Generates the shared JWT secret through Render. Runs `pnpm db:deploy` before starting Express. Optional invitation email settings belong here. |
| `whitespace-ws` | Shares the API's pooled connection and signing secret. HTTP health checks and WebSocket upgrades share one port. Keep one instance while room presence is stored in memory. |
| `whitespace-web` | Builds Next.js with the two public service URLs. The client converts the WebSocket service's HTTPS URL to WSS. Rebuild after changing either public URL. |

All three services build from the repository root with Node 24. The Blueprint sets the Vercel production domain as the primary frontend origin and retains the Render frontend as an allowed fallback. For a custom frontend domain, update both `FRONTEND_URL` entries to the exact HTTPS origin without a trailing slash. Set `ADDITIONAL_FRONTEND_ORIGINS` on both backends for any other trusted origins. Keep production credentials in Render. Use a separate local database for `pnpm dev`.

The frontend is also deployable to Vercel (root directory `apps/excalidraw_frontend`, Next.js, Node 24, `pnpm build`, workspace files enabled). Set `NEXT_PUBLIC_BACKEND_URL` and `NEXT_PUBLIC_WS_URL` to the existing HTTPS and WSS Render endpoints. The client makes a non-blocking request to both `/health` endpoints after hydration to initiate cold starts; these requests do not establish readiness or keep services permanently awake.

Free instances can sleep when idle. For always-on hosting, select paid instances and move `pnpm db:deploy` from the API start command to its pre-deploy command. Leave `node apps/http-backend/dist/index.js` as the API start command.

## Project structure

| Path | Responsibility |
| --- | --- |
| `apps/excalidraw_frontend` | Next.js user interface, room flows, canvas tools, geometry, and rendering |
| `apps/http-backend` | Express authentication, room, access-management, invitation, and history endpoints |
| `apps/ws-backend` | Authenticated room connections, persisted realtime operations, and cursor broadcasts |
| `packages/common` | Shared Zod schemas and HTTP/WebSocket data contracts |
| `packages/db` | Prisma schema, SQL migrations, database initialization script, and client |
| `packages/backend-common` | Backend JWT configuration |
| `packages/typescript-config` | Shared TypeScript configurations |
| `packages/eslint-config` | Shared ESLint configurations |
| `packages/ui` | Shared UI package components |
| `docs/FEATURE_IMPLEMENTATION_PLAN.md` | Feature implementation plan and design notes |

## HTTP API

The default API base URL is `http://localhost:3001`. Protected endpoints accept a JWT in `Authorization: Bearer <token>` (the raw token form is also accepted). Room endpoints enforce membership and role permissions.

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/signup` | Public | Create an account and receive a user ID and one-day JWT |
| `POST` | `/signin` | Public | Sign in and receive a one-day JWT |
| `POST` | `/room/default` | Signed in | Get or create the user's personal room |
| `POST` | `/room` | Signed in | Create a named room |
| `GET` | `/room/:slug` | Room member | Look up a room by slug |
| `GET` | `/rooms` | Signed in | List the user's rooms |
| `GET` | `/rooms/:roomId` | Room member | Read room details |
| `GET` | `/rooms/:roomId/members` | Room member | List room members and the caller's role |
| `POST` | `/room/:roomId/invitations` | Owner | Create an editor/viewer invitation and attempt email delivery |
| `GET` | `/room/:roomId/invitations` | Owner | List active invitations |
| `DELETE` | `/room/:roomId/invitations/:invitationId` | Owner | Revoke an unused invitation |
| `POST` | `/invitations/accept` | Signed in, matching email | Accept an invitation for the signed-in email address |
| `PATCH` | `/room/:roomId/members/:userId` | Owner | Change a member's role to editor or viewer |
| `DELETE` | `/room/:roomId/members/:userId` | Owner | Remove a member |
| `GET` | `/room/:roomId/shapes` | Room member | Load persisted board shapes |
| `GET` | `/chat/:roomId` | Room member | Read up to 50 legacy chat messages |

Example sign-in request:

```http
POST /signin
Content-Type: application/json

{"email":"ada@example.com","password":"your-password"}
```

## WebSocket protocol

Connect to `ws://localhost:8081` and send the raw JWT as the first text frame within five seconds. Then join an authorized room:

```json
{"type":"join_room","roomId":12}
```

Client message types include `join_room`, `leave_room`, `shape_create`, `shape_update`, `shape_delete`, `cursor`, and `chat`. Shape payloads follow `BoardShapeSchema` in `packages/common/src/types.ts`. The server validates the messages and room role, stores shape updates in PostgreSQL, then broadcasts accepted operations to members currently connected to that room.

## Room roles

| Role | View board | Edit shapes and chat | Manage membership and invitations |
| --- | --- | --- | --- |
| Owner | Yes | Yes | Yes |
| Editor | Yes | Yes | No |
| Viewer | Yes | No | No |

## Security and current limitations

- End-to-end encryption is **not implemented**. Shape data is stored as JSON in PostgreSQL. Do not describe the current application as end-to-end encrypted.
- Both servers require a random `JWT_SECRET` of at least 32 characters. Generate one with `node -p "require('node:crypto').randomBytes(48).toString('hex')"`. Rotating it invalidates existing sessions.
- Use HTTPS and WSS in production. Set `FRONTEND_URL` to the browser origin. WebSocket sessions close at token expiry.
- WebSocket room connection state is held in process memory. Database membership is authoritative, but multi-instance deployments need shared pub/sub for realtime fan-out.
- Shape updates use versions to reject stale writes. Durable operation IDs and acknowledgements are not implemented, so an interrupted edit may need to be repeated.
- Resend must be configured with a valid API key and sender to deliver invitation emails. If invitation email delivery fails, owners can still copy the generated invitation link from the room interface.
- The repository does not yet have an automated test suite configured.

For planned work and encryption design considerations, see [`docs/FEATURE_IMPLEMENTATION_PLAN.md`](FEATURE_IMPLEMENTATION_PLAN.md).

## Development commands

Run these commands from the repository root:

| Command | Description |
| --- | --- |
| `pnpm dev` | Initialize the local database and start the application services |
| `pnpm build` | Build workspace packages and applications |
| `pnpm lint` | Run configured workspace lint tasks |
| `pnpm check-types` | Run TypeScript checks across the workspace |
| `pnpm format` | Format TypeScript, TSX, and Markdown files with Prettier |

When changing a database model, update `packages/db/prisma/schema.prisma` and add the corresponding migration under `packages/db/prisma/migrations`. Put shared request, shape, and realtime message validation in `packages/common` so the frontend and servers use the same contracts.

## Troubleshooting

- **Database connection or creation fails:** Start PostgreSQL, check the host, port, username, password, and database name in the root `.env`, and confirm the role can connect to the `postgres` database and has `CREATEDB` permission. URL-encode special characters in the username and password.
- **Port already in use:** Check whether another process is using `3000`, `3001`, or `8081`, or set unused values with `FRONTEND_URL`, `PORT`, `WS_PORT`, `NEXT_PUBLIC_BACKEND_URL`, and `NEXT_PUBLIC_WS_URL` as appropriate.
- **Invitation email is missing:** Check `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in the root `.env`. Production senders must use a verified domain; the Resend test sender can only send to your own address. Check Resend's email activity and spam/quarantine folders, then restart the app after changing environment values.
- **Environment changes do not take effect:** Confirm `.env` is in the repository root and restart the relevant development process.
