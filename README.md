# Connectly

Connectly is a SvelteKit real-time communication platform.

## Phase 1 setup

1. Start PostgreSQL: `docker compose up -d postgres`
2. Copy `.env.example` to `.env` and replace development values if needed.
3. Generate auth tables: `npm run auth:schema`
4. Push the database schema: `npm run db:push`
5. Start the app: `npm run dev`

## Available scripts

- `npm run dev` - start SvelteKit
- `npm run check` - run Svelte and TypeScript checks
- `npm run lint` - run formatting and lint checks
- `npm run test:unit -- --run` - run unit tests
- `npm run db:push` - apply the Drizzle schema

## Phase 2 user system

Phase 2 adds application profiles and server-authorized social relationships:

- Profiles are linked one-to-one with Better Auth users in `user_profiles`.
- Usernames are normalized to lowercase and restricted to 3–30 letters, numbers, or underscores.
- Public IDs use the `CNX-` prefix and seven collision-resistant random characters.
- Discovery searches username, public ID, or email. Email matches never expose the email.
- Contact requests are stored in `contact_requests`; accepted relationships are stored canonically in `user_contacts`.
- Block relationships are stored in `user_blocks` and remove existing contact interactions.
- `user_presence` stores actual connection presence for Phase 4. For now it remains offline; status preferences are separate.
- Local avatar uploads are limited to JPEG, PNG, and WebP at 2 MB or less.

## Phase 2 routes

- `/app/settings/profile`
- `/app/profile/[username]`
- `/app/discover`
- `/app/friends`
- `/app/friends/requests`
- `/app/blocked`

## Database migration

- Generate migrations: `npm run db:generate`
- Apply migrations: `npm run db:migrate`
- Push the current development schema: `npm run db:push`

## Phase 3 messaging

Phase 3 uses PostgreSQL-backed direct and group conversations. No Socket.IO or live
broadcasting is implemented.

- Conversations use `conversations`, `conversation_members`, `messages`, and
  `message_reactions`.
- Direct conversations use a sorted `direct_key` and a unique index to reuse concurrent
  conversations safely.
- Message history uses stable `(createdAt, id)` cursor pagination.
- Every conversation and message operation derives authorization from the session and
  verifies membership.
- Reactions are unique per message, user, and emoji.
- `lastReadAt` and soft-deleted messages provide unread and history behavior.
- The unread count excludes the member's own messages.

Phase 3 routes:

- `/app/messages`
- `/app/messages/new`
- `/app/messages/group/new`
- `/app/messages/[conversationId]`
- `/app/messages/[conversationId]/members`

The Phase 3 migration is `drizzle/0001_phase3.sql`.


now phase 4,5,6,7,8,9,10 are waiting to devlope
