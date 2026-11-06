# WhiteSpace

WhiteSpace is a collaborative whiteboard monorepo. Signed-in users can create rooms, invite editors or viewers, and draw together on a shared canvas. The application uses Next.js, Express, WebSockets, Prisma, PostgreSQL, and a shared Zod contract package.

The canvas currently supports selection and moving, rectangles, circles, freehand strokes, text, stroke color, deletion, and undo/redo. Shape history is stored in PostgreSQL and realtime operations are broadcast to authorized room members.

## Requirements

- Node.js 20.12 or later
- pnpm 10
- PostgreSQL

Install dependencies:

```bash
corepack enable
corepack prepare pnpm@10.27.0 --activate
pnpm install
```

## Configure and run

Copy the root environment template and set your database credentials and JWT secret:

```powershell
Copy-Item .env.example .env
```

All packages read the single root `.env`. The PostgreSQL account in `DATABASE_URL` needs permission to create a database the first time the app runs. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to send verification and invitation email. Port 587 uses STARTTLS; port 465 uses TLS. `pnpm dev` ensures that database exists, generates the Prisma client, applies migrations, builds the database package, and starts the HTTP API, WebSocket server, and frontend:

```bash
pnpm dev
```

Open `http://localhost:3000`. The API listens on port `3001` and WebSockets use port `8081` by default. Set `NEXT_PUBLIC_BACKEND_URL`, `NEXT_PUBLIC_WS_URL`, `FRONTEND_URL`, `PORT`, and `WS_PORT` in the root `.env` to override those values.

## Rooms and access

Sign in to open your personal board. Use **Rooms** in the canvas toolbar to browse rooms you belong to or create a named room. Open **Manage** on a room to view members and, as its owner, create or revoke invitations, change editor/viewer roles, or remove members.

An invitation is a single-use link that expires after seven days and is bound to the invited email address. When SMTP is configured, WhiteSpace sends the link to that address; owners can still copy it from the room settings page. New accounts receive a verification link that expires after 24 hours. Email verification is required before an invitation can be accepted. If sending fails, the invitation link remains available to copy and signed-in users can request another verification email.

| Role | Read board | Edit board | Manage access |
| --- | --- | --- | --- |
| Owner | Yes | Yes | Yes |
| Editor | Yes | Yes | No |
| Viewer | Yes | No | No |

## Monorepo layout

| Path | Purpose |
| --- | --- |
| `apps/excalidraw_frontend` | WhiteSpace UI, rooms, invitations, and canvas tools |
| `apps/http-backend` | Authentication, room access, membership, invitations, and shape history API |
| `apps/ws-backend` | Authenticated realtime room operations and cursors |
| `packages/db` | Prisma schema, migrations, and database client |
| `packages/common` | Shared validation schemas and realtime message contracts |
| `packages/backend-common` | Shared backend configuration |
| `docs/FEATURE_IMPLEMENTATION_PLAN.md` | Implementation status, architecture boundaries, and encryption design notes |

## API overview

Protected endpoints accept an `Authorization` header with a JWT, either as a raw token or `Bearer <token>`.

| Method and path | Purpose |
| --- | --- |
| `POST /signup`, `POST /signin` | Create an account or obtain a JWT |
| `POST /verify-email` | Verify an email using its one-time token |
| `POST /email/verification/resend` | Send a new verification email (authenticated; rate limited) |
| `POST /room/default` | Create or get the signed-in user's personal room |
| `POST /room` | Create a named room |
| `GET /rooms` | List rooms for the signed-in user |
| `GET /rooms/:roomId` | Read room details when a member |
| `GET /room/:slug` | Look up a room by slug when a member |
| `GET /rooms/:roomId/members` | List room members |
| `POST /room/:roomId/invitations` | Create a one-time invitation (owner only) |
| `POST /invitations/accept` | Accept an invitation as the invited email account |
| `PATCH /room/:roomId/members/:userId` | Change a member to editor or viewer (owner only) |
| `DELETE /room/:roomId/members/:userId` | Remove a member (owner only) |
| `GET /room/:roomId/shapes` | Load persisted board shapes |

The HTTP API also retains `GET /chat/:roomId` for legacy message records. New canvas data uses the `RoomShape` model.

## Realtime messages

Connect to `ws://localhost:8081?token=<JWT>`, then join an authorized room with `{ "type": "join_room", "roomId": 12 }`. Client edits use `shape_create`, `shape_update`, and `shape_delete`; cursor presence uses `cursor`. The server validates messages, checks room membership and role, persists shape changes, and then broadcasts them. `packages/common/src/types.ts` is the protocol source of truth.

## Current boundaries

- End-to-end encryption is not implemented. Shape JSON is stored in PostgreSQL. Product copy does not claim otherwise. See the [encryption design notes](docs/FEATURE_IMPLEMENTATION_PLAN.md#end-to-end-encryption-design-if-retained-as-a-requirement) before making E2EE a product requirement.
- Email delivery requires working SMTP credentials in the root `.env`. Invitation sending is rate limited; manual link copy remains available if SMTP is down.
- Shape updates and deletes use revisions to reject stale writes and refresh the local shape. Durable operation IDs and acknowledgements are future work, so an edit interrupted during reconnect may need to be repeated.
- Realtime socket membership is held in memory for event routing. Database membership remains authoritative, but multi-instance WebSocket scaling needs shared pub/sub.
- The JWT is currently sent as a WebSocket query parameter. Use TLS (`wss://`) in deployment and account for URL logging.
- No automated test suite is configured yet.

## Useful commands

```bash
pnpm dev
pnpm build
pnpm lint
pnpm check-types
```
