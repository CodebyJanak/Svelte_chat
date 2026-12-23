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
