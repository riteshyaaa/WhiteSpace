<p align="center">
  <img src="apps/excalidraw_frontend/app/icon.svg" width="64" height="64" alt="">
</p>
<h1 align="center">WhiteSpace</h1>
<p align="center">A shared whiteboard for sketching ideas, mapping systems, and drawing together in real time.</p>
<p align="center">
  <a href="#quick-start">Quick start</a> &middot;
  <a href="docs/DEVELOPMENT.md#architecture">Architecture</a> &middot;
  <a href="docs/DEVELOPMENT.md#http-api">API</a> &middot;
  <a href="docs/DEVELOPMENT.md#troubleshooting">Troubleshooting</a>
</p>

## Features

- **Infinite canvas** &mdash; Pan, zoom, sketch freehand, and add text or shapes.
- **System diagrams** &mdash; Connect services and databases with arrows that bend around obstacles.
- **Editing** &mdash; Resize shapes, move groups, and undo or redo changes.
- **Shared rooms** &mdash; Invite editors or viewers, follow live cursors, and return to saved boards.

## Quick start

You'll need **Node.js 20.12+**, **pnpm 10.27.0**, and a running **PostgreSQL** server.

```bash
git clone https://github.com/riteshyaaa/WhiteSpace.git
cd WhiteSpace
pnpm install
cp .env.example .env
```

Edit the root `.env` and set two values.

| Variable | What to enter |
| --- | --- |
| `DATABASE_URL` | Your PostgreSQL connection string |
| `JWT_SECRET` | A random secret of at least 32 characters |

Resend is optional. You can share invitation links directly without email delivery.

```bash
pnpm dev
```

Open **[localhost:3000](http://localhost:3000)**. Startup applies migrations and launches all three services. If the database is missing, the PostgreSQL role needs `CREATEDB` to create it.

## Deployment

[Deploy all three services on Render with Neon PostgreSQL](docs/DEVELOPMENT.md#render-and-neon) using the [Blueprint](render.yaml).

## Built with

Next.js &middot; TypeScript &middot; Canvas 2D &middot; Express &middot; WebSockets &middot; Prisma &middot; PostgreSQL

[Developer guide](docs/DEVELOPMENT.md) &middot; [Project structure](docs/DEVELOPMENT.md#project-structure) &middot; [Known limitations](docs/DEVELOPMENT.md#security-and-current-limitations)
