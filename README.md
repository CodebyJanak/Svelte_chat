# Connectly

Connectly is a full-stack communication platform for profiles, contacts,
direct messaging, group conversations, workspaces, channels, attachments,
and persistent notifications. It is built with SvelteKit and PostgreSQL and
uses a persistent Node.js server so SvelteKit and Socket.IO run together.

Repository: [CodebyJanak/Svelte_chat](https://github.com/CodebyJanak/Svelte_chat)

## Features

- Email/password registration and sign-in.
- Public profiles, usernames, public IDs, discovery, blocking, and contacts.
- Direct and group conversations with replies, reactions, edits, and soft deletion.
- Real-time messages, typing indicators, read receipts, presence, and notifications.
- Workspaces, public/private channels, and workspace/channel authorization.
- Optional private file attachments with a development-only local provider.
- Cursor-based message history and protected conversation routes.

The repository does not include a public deployment or live URL.

## Technology Stack

- Svelte 5 and SvelteKit
- Node.js with the SvelteKit Node adapter
- TypeScript and Tailwind CSS
- PostgreSQL and Drizzle ORM
- Better Auth
- Socket.IO
- Zod
- Vitest and Playwright
- Docker Compose

## Architecture

The custom Node.js server shares one HTTP listener between SvelteKit and
Socket.IO. Authenticated Socket.IO connections are verified with the Better
Auth session cookie. Conversation and channel room membership is rechecked
against PostgreSQL before joining or publishing events.

Presence uses an in-memory, single-instance store. A single application
instance is therefore required for the basic deployment. Horizontal scaling
would require a Redis-backed presence implementation and Socket.IO adapter.

## Prerequisites

- Node.js 22 or a current supported Node.js LTS release
- npm
- Docker and Docker Compose for the local database
- Git

## Quick Start

Clone and install:

```bash
git clone https://github.com/CodebyJanak/Svelte_chat.git
cd Svelte_chat
npm install
```

Create the local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Start PostgreSQL and the application:

```bash
docker compose up -d postgres
npm run dev
```

Open `http://localhost:5173`.

## Environment Variables

Start with `.env.example`. Do not commit `.env` or real credentials.

```dotenv
NODE_ENV="development"
DATABASE_URL="postgresql://connectly:connectly@localhost:5432/connectly"
ORIGIN="http://localhost:5173"
PORT="5173"
BETTER_AUTH_SECRET=""
ALLOWED_APP_ORIGINS="http://localhost:5173"
SOCKET_ALLOWED_ORIGINS="http://localhost:5173"

STORAGE_PROVIDER="disabled"
LOCAL_STORAGE_DIR="./data/uploads"
ATTACHMENT_MAX_BYTES="26214400"

# Required only when STORAGE_PROVIDER=s3
S3_BUCKET=""
S3_REGION="auto"
S3_ENDPOINT=""
S3_ACCESS_KEY_ID=""
S3_SECRET_ACCESS_KEY=""
TEST_DATABASE_URL=""
```

| Variable                 | Purpose                                                                         |
| ------------------------ | ------------------------------------------------------------------------------- |
| `NODE_ENV`               | Use `production` outside local development.                                     |
| `DATABASE_URL`           | Managed PostgreSQL connection URL.                                              |
| `ORIGIN`                 | Public HTTPS origin used as the Better Auth base URL.                           |
| `PORT`                   | HTTP and Socket.IO listening port; production platforms normally provide this.  |
| `BETTER_AUTH_SECRET`     | High-entropy authentication signing secret.                                     |
| `ALLOWED_APP_ORIGINS`    | Comma-separated trusted application origins.                                    |
| `SOCKET_ALLOWED_ORIGINS` | Comma-separated Socket.IO CORS origins; `ALLOWED_APP_ORIGINS` takes precedence. |
| `STORAGE_PROVIDER`       | `disabled` for Render deployments, `local` only for development, or `s3`.       |
| `LOCAL_STORAGE_DIR`      | Local attachment directory; not suitable as persistent production storage.      |
| `ATTACHMENT_MAX_BYTES`   | Maximum attachment size in bytes.                                               |
| `S3_BUCKET`              | S3-compatible bucket name. Required for S3 storage.                             |
| `S3_REGION`              | S3-compatible region.                                                           |
| `S3_ENDPOINT`            | S3-compatible endpoint, such as a provider's HTTPS endpoint.                    |
| `S3_ACCESS_KEY_ID`       | Server-side object-storage access key ID.                                       |
| `S3_SECRET_ACCESS_KEY`   | Server-side object-storage secret access key.                                   |
| `TEST_DATABASE_URL`      | Optional separate PostgreSQL database for integration tests.                    |

Generate a local secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Database Setup

Docker Compose creates a PostgreSQL 17 database named `connectly`.

For a new database, first set `DATABASE_URL`, then apply the complete committed
migration history:

```bash
npm run db:migrate
```

The migration files are:

- `drizzle/0000_phase2.sql`
- `drizzle/0001_phase3.sql`
- `drizzle/0002_phase5_workspaces_channels.sql`
- `drizzle/0003_phase6_file_notifications.sql`

The migration journal is in `drizzle/meta/_journal.json`.

Do not use `npm run db:push` for production. Do not manually insert Drizzle
migration ledger rows or run destructive SQL as part of deployment. For an
existing database, identify the database and verify its actual tables and
ledger before deciding whether migration is safe. The local database may contain
Phase 1–5 tables while having an empty migration ledger, and the Phase 6 migration
has not been confirmed as applied. This repository does not automatically
baseline or modify that database.

To stop only the local database:

```bash
docker compose down
```

To permanently remove local database data:

```bash
docker compose down -v
```

## File Storage

For Render deployments, set `STORAGE_PROVIDER=disabled`. No S3 credentials,
Cloudflare R2 configuration, or paid object-storage service is required.
Upload controls are hidden and upload/download operations return a clear disabled
response.

Development storage can use `STORAGE_PROVIDER=local` and `LOCAL_STORAGE_DIR`.
Local storage is deliberately rejected in `NODE_ENV=production`; Render's
temporary filesystem is never used as persistent production storage.

S3-compatible storage remains available only as an explicit optional
configuration for deployments that choose to provide it. Set `STORAGE_PROVIDER=s3`
and the S3 variables only if a separate provider is intentionally configured.

## Development Commands

| Command                      | Purpose                                                    |
| ---------------------------- | ---------------------------------------------------------- |
| `npm run dev`                | Start the Vite/SvelteKit and Socket.IO development server. |
| `npm run build`              | Create the production Node.js build.                       |
| `npm run start`              | Start the built SvelteKit and Socket.IO production server. |
| `npm run check`              | Run Svelte and TypeScript checks.                          |
| `npm run lint`               | Check formatting and ESLint rules.                         |
| `npm run test:unit -- --run` | Run unit tests once.                                       |
| `npm run test:e2e`           | Install Playwright and run browser tests.                  |
| `npm run db:migrate`         | Apply committed Drizzle migrations.                        |
| `npm run db:generate`        | Generate a migration after schema changes.                 |
| `npm run db:push`            | Development-only schema push.                              |
| `npm run db:studio`          | Open Drizzle Studio.                                       |

## Production Deployment

Use a persistent Node.js provider such as Railway or Render. Connectly is not
appropriate for a static host or a serverless split where SvelteKit and
Socket.IO run in separate processes. The basic deployment is single-instance.

Deploy one application instance with:

```text
Build command: npm ci && npm run build
Start command: npm run start
Health check: /health
Port: provider-assigned PORT
```

Before deployment:

1. Provision managed PostgreSQL and copy its TLS-compatible connection URL.
2. Set `DATABASE_URL`, `ORIGIN`, `BETTER_AUTH_SECRET`,
   `ALLOWED_APP_ORIGINS`, `SOCKET_ALLOWED_ORIGINS`, and `PORT`.
3. Set `NODE_ENV=production`.
4. Set `STORAGE_PROVIDER=disabled`; no object-storage provider is required.
5. Migrate only a new database or an explicitly verified existing database.
6. Configure the provider to terminate HTTPS and route public WebSocket traffic
   to the same application instance.
7. Set the platform health check to `/health`.

For a container deployment, the included `Dockerfile` builds a non-root runtime
image with a container health check. The Docker image contains no credentials.
Run migrations as an explicit deployment step rather than automatically in the
container entrypoint.

After deployment, verify:

- `https://YOUR_PUBLIC_URL/health` returns HTTP 200.
- Registration, sign-in, profile, direct chat, and file upload work.
- Socket.IO connects and messages and typing indicators update.
- Private attachments are inaccessible to non-members.
- HTTPS cookies and authentication callbacks work.

## Docker

Build and run locally:

```bash
docker build -t connectly .
docker run --rm -p 3000:3000 \
  -e DATABASE_URL="postgresql://..." \
  -e ORIGIN="http://localhost:3000" \
  -e BETTER_AUTH_SECRET="replace-with-a-generated-secret" \
  -e ALLOWED_APP_ORIGINS="http://localhost:3000" \
  connectly
```

The local Docker Compose file is for PostgreSQL development only.

## Health Check

`GET /health` performs a lightweight PostgreSQL query and returns:

- `200 {"status":"ok"}` when the application and database are reachable.
- `503 {"status":"unavailable"}` when the database check fails.

It does not return credentials, stack traces, or infrastructure details.

## Socket.IO

WebSocket connections require authentication and originate from an allowed
application origin. Room joins recheck PostgreSQL membership, and private
notification rooms are not exposed as broad broadcast rooms. Behind an HTTPS
reverse proxy, preserve WebSocket upgrade headers and route `/socket.io/`
to the same Node process.

## Security Considerations

- Keep database and object-storage credentials in environment variables.
- Use a unique high-entropy `BETTER_AUTH_SECRET`.
- Use the public HTTPS origin for `ORIGIN`.
- Keep `ALLOWED_APP_ORIGINS` and `SOCKET_ALLOWED_ORIGINS` narrow.
- Do not use the local filesystem for durable user uploads.
- Private attachments and conversation/channel operations recheck authorization.
- Run the container as a non-root user.

## Known Limitations

- Presence and Socket.IO state are single-instance only.
- The repository has no Redis-backed horizontal scaling configuration.
- Database integration tests require `TEST_DATABASE_URL`.
- No public deployment or live demo URL is included.
- Screenshots and a product demo are not included.
- Workspace invitation and role-management UI workflows are not complete as
  public-product claims.

## Screenshots

Screenshots are pending. Add public reviewer-safe screenshots here after they
are produced.

## License

No license file is currently included. Copyright remains with the repository
owner until a license is added.

## Hack Club Phantom Submission

Use the following placeholders until external deployment is completed:

- Project name: Connectly
- Public repository URL: `https://github.com/CodebyJanak/Svelte_chat`
- Live application URL: `<TO BE ADDED AFTER PUBLIC DEPLOYMENT>`
- Project description: A private real-time communication platform for profiles,
  contacts, direct/group chats, workspaces, channels, attachments, and notifications.
- Main technologies: SvelteKit, Svelte 5, Node.js, PostgreSQL, Drizzle ORM,
  Better Auth, Socket.IO, and S3-compatible storage.
- Reviewer access: Register through the public live application. Use separate
  accounts to test discovery, contacts, conversations, and private channels.
- Known limitations: Single-instance presence and Socket.IO state; no public
  deployment is claimed until it is verified.
- Deployment status: **Locally prepared; external deployment pending credentials
  and hosting setup.**
