# Collaboration and whiteboard implementation plan

## Scope and current status

This document records the implementation order and the contracts shared across the API, WebSocket server, database, and frontend.

1. **Room membership, roles, and API authorization — implemented.** `OWNER`, `EDITOR`, and `VIEWER` membership is stored in `RoomMember`. Existing room owners are backfilled by migration. HTTP and WebSocket access checks use membership records.
2. **Room dashboard, room creation, and invitations — implemented.** Signed-in members can browse rooms, create named rooms, inspect members, and manage invitations. Invite links are single-use, expire after seven days, are sent by SMTP when configured, and are bound to a verified invited email address.
3. **Shared shape model and persistence — implemented.** Shared Zod schemas define the room shape contract. Shapes are persisted as validated JSON records in `RoomShape`; existing rectangle and circle messages are migrated when possible.
4. **Canvas editing tools — implemented in the first usable pass.** The canvas supports selecting and moving shapes, rectangles, circles, freehand strokes, text, stroke color, deletion, and local undo/redo commands that are sent to the server.
5. **Realtime operations and cursors — implemented in the first usable pass.** Shape create/update/delete operations are serialized per connection, authorized, persisted, and broadcast to authorized room members. Cursor updates are ephemeral and rate limited.
6. **Encryption — design decision remains open.** The application does not currently provide end-to-end encryption. Product copy no longer claims it does. See the design notes below before making E2EE a requirement.

## Architecture boundaries

- `packages/common` owns schemas for roles, invitations, board shapes, and client realtime messages. Frontend and backend validate against the same definitions.
- `packages/db/prisma` owns room membership, invitations, and persisted shapes. Each schema change has a forward-only migration.
- `apps/http-backend/src/auth` owns token authentication. `apps/http-backend/src/rooms` owns room access, memberships, invitations, and shape history routes.
- `apps/ws-backend/src/auth`, `src/rooms`, and `src/protocol` own socket identity, membership checks, and error envelopes. Database writes happen before broadcasts.
- `apps/excalidraw_frontend/components` owns screens and controls. `draw/` owns canvas input, rendering, local history, and realtime event handling.

## Access rules

| Action | Owner | Editor | Viewer |
| --- | --- | --- | --- |
| List and open a room they belong to | Yes | Yes | Yes |
| Read shapes and member list | Yes | Yes | Yes |
| Create, move, or delete shapes | Yes | Yes | No |
| Send a cursor position | Yes | Yes | Yes |
| Create/revoke invitations or change/remove members | Yes | No | No |

Room membership is checked on every protected HTTP request and every state-changing WebSocket message. The socket keeps an in-memory room set for routing, but that set is not treated as proof of current authorization.

## Persistence and realtime contract

`BoardShapeSchema` is the canonical shape contract. Persisted `RoomShape.data` contains the full shape with a stable UUID and revision. Its database row also records room, creator, shape type, revision, and timestamps. Shape history is read from the HTTP API after the client joins; the client subscribes before loading history and merges by shape ID to avoid missing changes during initial load.

Realtime messages are JSON envelopes validated by `ClientRealtimeMessageSchema`. The server processes messages in order per socket, checks membership/role, commits edits, and broadcasts the resulting shape event only to current room members. Cursor events are transient, rate limited, and never written to the database.

Each shape update or delete includes its expected revision. The database only applies the operation when the stored revision still matches, then increments it. A stale client receives the latest shape and replaces its local copy instead of overwriting another member's edit. Undo/redo reads the current revision and applies an inverse update for edits. Operation IDs and durable acknowledgements are still absent, so reconnecting during an in-flight edit can require the user to repeat that edit.

## Invitation behavior and limit

The API stores only a SHA-256 hash of each random invitation token. The raw token is returned once to the owner to form a copyable URL and sent by SMTP when configured. A token can be claimed once, before expiry, by a signed-in account whose verified email matches the invitation. Verification tokens are also hashed, expire after 24 hours, and are consumed once. SMTP delivery is rate limited for invitation and verification emails. Invite links remain copyable if mail delivery fails.

## End-to-end encryption design, if retained as a requirement

The current application stores shape JSON in PostgreSQL and sends shape payloads through the WebSocket server as plaintext. It has no client-side encryption or key management. Do not describe this implementation as end-to-end encrypted.

If E2EE is required, make encryption a separate protocol version and design it before changing persistence:

1. Generate a random 256-bit key in the browser for each room. Keep the key out of API requests, logs, database rows, and WebSocket URLs sent to the server.
2. Encrypt each persisted shape operation in the browser with AES-256-GCM and a fresh 96-bit nonce. Store an envelope containing protocol version, nonce, ciphertext, and the minimum routing metadata needed by the server. Bind room ID, object ID, operation ID, and version as authenticated additional data.
3. Deliver the room key to invited users through an authenticated key-wrapping scheme. A link fragment is a possible prototype transport because fragments are not sent in HTTP requests, but it does not provide safe recovery, device identity, or reliable revocation. A production design should use public-key identities or an explicit passphrase/key export flow.
4. Define rotation and history behavior before shipping invitations. Removing a member requires a new room key for future edits; old members may still retain history or keys they already received. Rotation cannot make a recipient forget data they previously downloaded.
5. Add versioned encrypted history, key recovery, browser storage rules, multi-device onboarding, and migration handling. Until those are implemented and reviewed, describe encryption only in terms that match the deployment (for example, HTTPS/WSS in transit when TLS is configured).

## Completion checks

Before calling these features production-ready, add automated coverage for role authorization, invitation expiry and single-use behavior, legacy shape migration, malformed shape payloads, concurrent socket operations, reconnect/history merge, viewer write rejection, and undo/redo against concurrent edits. Also verify HTTPS/WSS deployment settings and rate limits for invitation and socket traffic.
