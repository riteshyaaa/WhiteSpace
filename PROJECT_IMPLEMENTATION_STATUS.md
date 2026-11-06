# WhiteSpace implementation status

This document describes the features currently implemented in the repository, how the main flows work, which earlier problems they address, and what remains. It reflects the code and project notes as of 7 November 2026.

## Project overview

WhiteSpace is a collaborative whiteboard monorepo. The frontend uses Next.js and a custom Canvas 2D renderer. The HTTP API and WebSocket service use Express, Prisma, PostgreSQL, and shared Zod contracts in `packages/common`.

Run the workspace from the repository root with `pnpm dev`. The command ensures the configured PostgreSQL database exists, generates Prisma Client, deploys migrations, builds the database package, and starts the HTTP API, WebSocket service, and frontend. Copy `.env.example` to the root `.env` first. SMTP settings are needed for email delivery.

## Features built and how they work

| Feature | Implementation | User-facing result |
| --- | --- | --- |
| Authentication | Signup and signin routes issue JWTs. HTTP requests verify the token in auth middleware; WebSocket connections verify their token during connection. | Users sign in and open their personal board. |
| Room membership and roles | `RoomMember` stores `OWNER`, `EDITOR`, or `VIEWER`. HTTP routes and WebSocket writes check the database membership and allowed role. | Owners manage access; editors draw; viewers can read. |
| Rooms dashboard and creation | Authenticated room routes create named rooms and list rooms for the current member. | Users can browse rooms and create additional rooms. |
| Invitations | Invitation tokens are random, stored as SHA-256 hashes, bound to an email and role, expire after seven days, and are claimed once. Owners can manage members and revoke invitations. | Owners invite editors or viewers, share a link, change roles, or remove members. |
| Email verification and delivery | The API stores a hash of a one-time verification token with a 24-hour expiry. Nodemailer sends verification and invitation emails over SMTP when configured. Invitation acceptance requires a signed-in account whose verified email matches the invited address. | New users can verify email; invitees can accept a room invitation. Owners can still copy the invite link if email delivery fails. |
| Shared shape model | `packages/common` defines the Zod contract for rectangles, ellipses, diamonds, straight lines, arrows, freehand strokes, and text. `RoomShape` stores shape JSON, creator, type, revision, and timestamps. Migrations import supported legacy shapes and add database enum values as new shape types are introduced. | Shapes can be loaded again after leaving or reconnecting to a board. |
| Canvas tools and camera | The Canvas 2D frontend supports selecting and moving shapes, cycling through overlaps, marquee and Shift-click multi-selection, group drag/delete/undo/redo, rectangles, circles, diamonds, lines, arrows, freehand strokes, click-to-type multiline text, and an unbounded world-space camera. | Members with edit permission can select nested objects and create system diagrams anywhere on the board. Touch users can pan and pinch to zoom; wheel/trackpad scrolling pans, Ctrl/Command + wheel zooms, and on-screen controls adjust/reset zoom. |
| Realtime collaboration | The WebSocket server validates shared message schemas, checks room authorization, persists shape changes, then broadcasts them to room members. Cursor positions are transient and rate limited. | Connected members see authorized edits and remote cursors. |
| Stale-edit protection | Each persisted shape has a revision. Update and delete operations include the expected revision; stale operations are rejected and the sender receives the current shape. Undo/redo uses the current shape revision. | A stale client does not silently overwrite a newer persisted edit. |
| Reconnect and recovery | The frontend retries dropped WebSocket connections with increasing delays, rejoins the room, and reloads persisted shape history. | A temporary disconnect is recoverable without manually refreshing the page. |

## Recent canvas changes and how they work

- **Unbounded canvas navigation:** shapes are stored in world coordinates. A camera transform applies pan offsets and zoom during rendering, while pointer positions are converted back into world coordinates for drawing and selection. Two-finger touch gestures pan and pinch-zoom; wheel scrolling pans; Ctrl/Command + wheel zooms around the pointer. Toolbar controls adjust zoom or reset the camera.
- **System diagram shapes:** diamonds, straight lines, and arrows were added to the shared Zod shape contract and Canvas 2D renderer. Line and arrow endpoints are stored as coordinates. The Prisma `ShapeType` enum and WebSocket persistence mapping include the new values, with forward-only migrations so the server can persist, broadcast, and reload them.
- **Overlapping and group selection:** hit testing returns every shape under a pointer in top-to-bottom order. Repeated clicks at the same location cycle through those hits. Dragging on empty space creates a marquee, and shape bounds intersecting that marquee are selected; Shift-click toggles one shape. A selected ID set drives outlines and group operations. Move/delete history stores arrays of before/after shapes so one undo restores or reverts the whole group.
- **Click-to-type text:** the toolbar only selects the text tool; it no longer contains a text input. Clicking the board creates a focused DOM textarea positioned over the clicked world coordinate using the current camera transform. Blur or Ctrl/Command + Enter commits it as a shared text shape; Escape cancels. Text is multiline, rendered line by line, and stored/synced through the same validated shape pipeline.
- **Toolbar presentation:** the tool strip is centered at the top of the screen with a light gray surface. Tool icons use dark neutral idle colors and an indigo selected state. The room role is not displayed in the toolbar.

## Problems addressed and solutions

| Earlier problem | Solution in the current code |
| --- | --- |
| Room endpoints and sockets did not consistently enforce membership. | `RoomMember` is the authorization source; HTTP access middleware and WebSocket message handlers check current membership and role. |
| Users had no way to create or browse rooms or manage membership in the UI. | The rooms dashboard and room access screen provide room creation, listing, member management, and invitations. |
| Canvas updates were not persisted in a reusable shape model. | Shapes now use a shared validated contract and persist in `RoomShape`; the board loads them through the shape-history API. |
| Socket messages could reach rooms without the correct access checks. | The socket authenticates the user, verifies room membership, rejects viewer edits, persists authorized changes, and then broadcasts them. |
| Concurrent edits could overwrite a newer shape. | Database revision checks reject stale update/delete operations and return the latest shape to the sender. |
| A dropped socket left the user at a dead end. | The frontend retries, rejoins, and reloads shape history after reconnecting. |
| Overlapping shapes made it hard to select an object inside another; group selection was missing. | Repeated clicks cycle through every hit shape. A marquee selects all intersecting bounds, and Shift-click toggles individual shapes. Group movement, deletion, and undo/redo operate on the selected set. |
| New line and arrow tools displayed locally but could fail to save or appear for collaborators because the database enum only allowed the original shapes. | Added `LINE` and `ARROW` to the Prisma enum and a migration; updated the WebSocket persistence mapping to accept the new values. |
| Text required entering content into the toolbar before placing it. | Removed the toolbar input and added a canvas-positioned textarea that commits multiline content into a text shape. |
| Invitation email addresses were not proven to belong to the accepting account. | Email verification is required before an invitation can be accepted; both verification and invite tokens are stored hashed and expire. |
| Landing page claims could imply end-to-end encryption. | The application documentation and product copy state that E2EE is not implemented. Shape JSON is readable by the backend and stored in PostgreSQL. |

## Email configuration

Set these variables in the single root `.env` to enable email delivery:

```dotenv
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USER="your-smtp-username"
SMTP_PASS="your-smtp-password"
SMTP_FROM="WhiteSpace <no-reply@example.com>"
```

Port 587 uses STARTTLS; port 465 uses implicit TLS. If SMTP is unavailable, signup still creates the account and the verification screen offers a resend action. Invitation creation still returns a copyable link. Email sending is rate limited.

Email verification is currently required for accepting room invitations. An unverified user can still sign in and use their personal board.

## Remaining work and limitations

1. **End-to-end encryption:** no client-side encryption or room-key management exists. Decide whether E2EE is a product requirement. If it is, design key sharing, rotation, recovery, encrypted history, and migration before implementing it.
2. **Multiple WebSocket instances:** socket room membership and cursor presence are process-local. Horizontal scaling needs a shared pub/sub and presence layer.
3. **Durable realtime operations:** operations do not have durable IDs or acknowledgements. If a connection drops around an in-flight edit, the user may need to repeat the edit.
4. **Canvas editing depth:** existing shapes cannot be resized, existing text cannot be edited in place, and the toolbar does not provide fill-color editing. Line and arrow endpoints are free placed; they are not yet bound to shapes, so moving a service box does not move its connectors automatically.
5. **Conflict feedback:** stale operations are reconciled with the latest server shape, but the UI does not yet explain to the user that a conflict occurred.
6. **Automated tests:** there is no configured automated test suite. Authorization, invitation expiry/single-use behavior, email verification, concurrent edits, reconnect recovery, and undo/redo need automated coverage.
7. **Production hardening:** deployment should use HTTPS/WSS. The WebSocket JWT is currently sent in the URL query string, so request URL logging must be controlled. SMTP settings, operational monitoring, and broader rate-limit strategy also need deployment review.
8. **Room administration:** transferring room ownership is not implemented.

The latest database, HTTP backend, and frontend production builds completed successfully during implementation. Those builds check compilation and bundling; they do not replace runtime or automated behavior tests.

## Source map

- `apps/excalidraw_frontend/components`: authentication, room dashboard/access, invitations, verification, and canvas UI.
- `apps/excalidraw_frontend/draw`: canvas tools, rendering, geometry, shape API, and local undo/redo.
- `apps/http-backend/src/auth`: signup/signin, JWT middleware, email verification, and verification rate limits.
- `apps/http-backend/src/email`: SMTP email sending and invitation email rate limiting.
- `apps/http-backend/src/rooms`: room routes, membership/roles, invitations, and persisted shape history.
- `apps/ws-backend/src`: authenticated WebSocket protocol, membership enforcement, persistence, revision checks, and broadcasts.
- `packages/common/src/types.ts`: shared role, invitation, shape, and realtime message schemas.
- `packages/db/prisma/schema.prisma` and `packages/db/prisma/migrations`: database schema and forward-only migrations.
- `README.md`: setup instructions and API overview.
- `docs/FEATURE_IMPLEMENTATION_PLAN.md`: architecture notes and the E2EE design outline.
