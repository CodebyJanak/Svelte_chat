# Connectly

Connectly is a full-stack social chat application built with SvelteKit and
PostgreSQL. It provides account authentication, customizable profiles,
contact discovery and requests, blocking, and direct or group conversations.

Repository: [CodebyJanak/Svelte_chat](https://github.com/CodebyJanak/Svelte_chat)

## Table of Contents

- [What You Can Do](#what-you-can-do)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Environment Variables](#environment-variables)
- [Database Setup](#database-setup)
- [Running the App](#running-the-app)
- [Available Scripts](#available-scripts)
- [Main Routes](#main-routes)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Current Limitations](#current-limitations)
- [Contributing](#contributing)
- [License](#license)

## What You Can Do

- Register and sign in with email and password.
- Create a profile with a username, display name, bio, and avatar.
- Receive a unique `CNX-` public ID for sharing or discovery.
- Search for people by username, public ID, or email.
- Send, accept, reject, or cancel contact requests.
- Remove contacts and block or unblock users.
- Start private direct conversations or create group conversations.
- Send, reply to, edit, soft-delete, and react to messages.
- Paginate message history with stable cursor-based loading.
- Mute, archive, and mark conversations as read.
- View unread counts and manage group members and ownership.
- Upload local avatars in JPEG, PNG, or WebP format, up to 2 MB.

## How It Works

### Authentication

Better Auth handles account registration, password authentication, sessions,
and cookies. SvelteKit server hooks attach the authenticated user to each
request, and protected application routes require a valid session.

### Profiles and Social Connections

Every authenticated account can have a profile with a normalized username.
Usernames contain 3–30 letters, numbers, or underscores. Discovery supports
username, public ID, and email searches, but email addresses are never
returned in public discovery results.

Contact requests and accepted contacts are stored separately. Blocking a user
removes existing contact interactions and prevents blocked users from starting
or joining conversations with the blocker.

### Messaging

Conversations are stored in PostgreSQL rather than in memory. Direct chats use
a canonical pair key so concurrent requests reuse one conversation instead of
creating duplicates.

Every conversation, message, reaction, and membership operation checks the
authenticated user's membership and permissions. Message history uses
`(createdAt, id)` cursor pagination, and unread counts exclude the member's
own messages.

### Real-Time Communication

The custom Node development and production servers attach Socket.IO to the
same HTTP listener as SvelteKit. The Socket.IO handshake verifies the Better
Auth session cookie server-side; a client-provided user ID is never trusted.
Every room join and sensitive event rechecks PostgreSQL conversation
membership. Socket events reuse the existing message, reaction, and read-state
services, so PostgreSQL remains the source of truth.

Supported real-time events include persisted message creation, edit, deletion,
reactions, typing indicators, read receipts, and presence updates. Conversation
rooms use `conversation:<conversationId>` names and are populated only from
database memberships. The UI reconciles message IDs to prevent duplicate
displays and synchronizes missed messages using the existing `(createdAt, id)`
cursor strategy.

Presence uses an in-memory, single-instance connection store. It is removed
from the active connection count only after a user's final socket disconnects.
The store is isolated behind a small interface so a Redis-backed implementation
can replace it for horizontal scaling. Redis Socket.IO adapter support is not
enabled for the basic local setup.

## Tech Stack

- [Svelte 5](https://svelte.dev/) and [SvelteKit](https://svelte.dev/docs/kit)
- [Vite](https://vite.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [PostgreSQL](https://www.postgresql.org/)
- [Drizzle ORM](https://orm.drizzle.team/)
- [Better Auth](https://www.better-auth.com/)
- [Socket.IO](https://socket.io/)
- [Zod](https://zod.dev/)
- [Vitest](https://vitest.dev/) and [Playwright](https://playwright.dev/)

## Prerequisites

- **Node.js:** a current LTS release
- **npm:** included with Node.js
- **Docker and Docker Compose:** for the local PostgreSQL database
- **Git:** for cloning and contributing

## Quick Start

1. Clone the repository:

   ```bash
   git clone https://github.com/CodebyJanak/Svelte_chat.git
   cd Svelte_chat
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create a local environment file:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Start PostgreSQL:

   ```bash
   docker compose up -d postgres
   ```

5. Generate the Better Auth schema:

   ```bash
   npm run auth:schema
   ```

6. Apply the database schema:

   ```bash
   npm run db:push
   ```

7. Start the development server:

   ```bash
   npm run dev
   ```

8. Open `http://localhost:5173`.

## Environment Variables

Create `.env` from `.env.example`:

```dotenv
DATABASE_URL="postgres://connectly:connectly@localhost:5432/connectly"
ORIGIN="http://localhost:5173"
BETTER_AUTH_SECRET=""
PORT="5173"
SOCKET_ALLOWED_ORIGINS="http://localhost:5173"
```

| Variable                 | Purpose                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `DATABASE_URL`           | PostgreSQL connection string. The Docker setup uses the value shown above.                  |
| `ORIGIN`                 | Public origin used by the app and Better Auth. Use `http://localhost:5173` locally.         |
| `BETTER_AUTH_SECRET`     | High-entropy signing secret for authentication. Use a strong, unique value in production.   |
| `PORT`                   | HTTP and Socket.IO server port. Defaults to `5173` in development and `3000` in production. |
| `SOCKET_ALLOWED_ORIGINS` | Comma-separated browser origins allowed to connect to Socket.IO in production.              |

Do not commit a real secret or production credentials. Replace the placeholder
with a securely generated value before deploying.

### File storage

By default, attachments use private local disk storage under `data/uploads`.
The directory is not exposed by the static server and all downloads recheck
authentication and conversation membership.

Set `ATTACHMENT_MAX_BYTES` to configure the maximum upload size. The default is
25 MB. Supported uploads are JPEG, PNG, WebP, GIF, PDF, plain text, CSV, and ZIP
files. Stored objects use opaque keys and metadata remains in PostgreSQL.

For S3-compatible object storage, set:

```dotenv
STORAGE_PROVIDER="s3"
S3_BUCKET="connectly"
S3_REGION="auto"
S3_ENDPOINT="https://storage.example.com"
S3_ACCESS_KEY_ID=""
S3_SECRET_ACCESS_KEY=""
```

Keep S3 credentials server-side. S3 downloads use short-lived signed URLs after
the application authorization check.

## Database Setup

Docker Compose creates a PostgreSQL 17 database named `connectly` with
persisted storage in the `connectly-postgres` volume.

Useful database commands:

```bash
# Apply the current development schema
npm run db:push

# Generate a migration from schema changes
npm run db:generate

# Run pending migrations
npm run db:migrate

# Open Drizzle Studio
npm run db:studio
```

The repository also includes migration
[`drizzle/0001_phase3.sql`](drizzle/0001_phase3.sql) for the Phase 3 messaging
schema.

Phase 5 adds workspaces and channels through
[`drizzle/0002_phase5_workspaces_channels.sql`](drizzle/0002_phase5_workspaces_channels.sql).
Workspaces have OWNER, ADMIN, and MEMBER roles. Channels reuse existing
conversation and message records: public channels require workspace membership
and channel membership, while private channels require explicit channel
membership. Socket.IO authorization rechecks channel membership before
subscribing to or publishing channel conversation events.

To stop the database:

```bash
docker compose down
```

To stop it and delete all local database data:

```bash
docker compose down -v
```

> The destructive `down -v` command permanently removes the Docker volume.

## Running the App

Development:

```bash
npm run dev
```

Production build:

```bash
npm run build
npm run start
```

The development and production servers share one HTTP listener with Socket.IO.
Set `DATABASE_URL`, `ORIGIN`, `BETTER_AUTH_SECRET`, `PORT`, and
`SOCKET_ALLOWED_ORIGINS` before starting. Production should serve one Node
instance behind HTTPS and use an explicit origin allowlist.

## Available Scripts

| Command                      | Description                                          |
| ---------------------------- | ---------------------------------------------------- |
| `npm run dev`                | Start the shared Vite/SvelteKit and Socket.IO server |
| `npm run build`              | Create a production build                            |
| `npm run preview`            | Preview the production build                         |
| `npm run start`              | Start the built app with SvelteKit and Socket.IO     |
| `npm run check`              | Run Svelte and TypeScript checks                     |
| `npm run lint`               | Check formatting and lint rules                      |
| `npm run format`             | Format the repository with Prettier                  |
| `npm run test:unit -- --run` | Run unit tests once                                  |
| `npm run test:e2e`           | Install Playwright and run browser tests             |
| `npm test`                   | Run unit and end-to-end test suites                  |
| `npm run db:push`            | Push the current schema to PostgreSQL                |
| `npm run db:generate`        | Generate Drizzle migrations                          |
| `npm run db:migrate`         | Apply Drizzle migrations                             |
| `npm run db:studio`          | Open Drizzle Studio                                  |
| `npm run auth:schema`        | Regenerate the Better Auth database schema           |

## Main Routes

| Route                                    | Purpose                                         |
| ---------------------------------------- | ----------------------------------------------- |
| `/`                                      | Public landing page                             |
| `/auth/login`                            | Sign in or register                             |
| `/app`                                   | Signed-in application overview                  |
| `/app/settings/profile`                  | Edit profile information and discovery settings |
| `/app/profile/[username]`                | View a public profile                           |
| `/app/discover`                          | Search for and add or block users               |
| `/app/friends`                           | View accepted contacts                          |
| `/app/friends/requests`                  | Manage incoming and outgoing requests           |
| `/app/blocked`                           | View and unblock blocked users                  |
| `/app/messages`                          | View conversations and unread counts            |
| `/app/messages/new`                      | Start a direct conversation                     |
| `/app/messages/group/new`                | Create a group conversation                     |
| `/app/messages/[conversationId]`         | Read and send conversation messages             |
| `/app/messages/[conversationId]/members` | Manage group members and ownership              |

## Testing

Run all static checks and unit tests:

```bash
npm run check
npm run lint
npm run test:unit -- --run
```

Run browser tests:

```bash
npm run test:e2e
```

Integration tests in
[`src/lib/server/messaging.integration.spec.ts`](src/lib/server/messaging.integration.spec.ts)
can use `TEST_DATABASE_URL` for a separate test PostgreSQL database.

## Project Structure

```text
src/
  hooks.server.ts         Better Auth request hook
  routes/
    auth/                 Sign-in and registration
    app/                  Protected application pages
  lib/
    server/
      auth.ts             Better Auth configuration
      conversations.ts    Conversation and membership logic
      messages.ts         Message, reaction, and cursor logic
      profiles.ts         Profile and contact logic
      db/                 Drizzle database and schemas
      socket/             Socket.IO, room, presence, typing, and sync logic
  client/
    socket.ts             Browser Socket.IO singleton
drizzle/
  migrations and metadata
server/
  dev.ts                  Shared Vite/SvelteKit and Socket.IO development server
  prod.ts                 Shared production Node and Socket.IO server
static/
  public static assets
test-results/
  Playwright test output
```

## Current Limitations

- Presence is single-instance in memory; horizontal scaling requires a
  Redis-backed presence implementation and Socket.IO adapter.
- Database integration tests require an explicitly configured
  `TEST_DATABASE_URL`; the existing suite is intentionally skipped without one.
- No public deployment or live demo URL is currently documented.
- Screenshots and a product demo are not included in this repository yet.

## Contributing

1. Create a branch from `main`.
2. Keep changes focused and follow the existing SvelteKit and Drizzle patterns.
3. Run `npm run check`, `npm run lint`, and the relevant test suite.
4. Open a pull request that explains the behavior change and includes
   screenshots for meaningful UI changes.

## License

No license file is currently included in this repository. Copyright for the
code remains with the repository owner until a license is added.
