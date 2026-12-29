# Connectly Production Deployment

This guide describes deployment to a persistent Node.js hosting provider such
as Railway or Render. It does not provide credentials or claim that a public
deployment exists.

## 1. Choose the service

Use a service that keeps a Node.js process running and supports WebSockets,
HTTPS, environment variables, persistent managed PostgreSQL, and S3-compatible
object storage.

The application must remain a single Node.js process. Do not deploy SvelteKit
and Socket.IO as separate serverless functions.

## 2. Create the provider project

1. Create a Node.js/web-service project.
2. Connect the GitHub repository, or upload the repository through the
   provider's supported workflow.
3. Select the `main` branch.
4. Set the build command to `npm ci && npm run build`.
5. Set the start command to `npm run start`.
6. Set the health-check path to `/health`.

Provider-specific public URL settings are completed after the service starts.

## 3. Provision PostgreSQL

Provision managed PostgreSQL through the hosting provider or a separate managed
database provider.

Set `DATABASE_URL` to the provider's TLS-compatible PostgreSQL URL. Keep the
full credential-bearing URL only in provider secrets.

Before migrating:

- Confirm the exact target database.
- For a new database, run `npm run db:migrate` once it is connected to that
  database.
- For an existing database, inspect the tables and the Drizzle migration ledger.
  Do not run `db:push`, `db:migrate` blindly, or manually add ledger rows.
- Do not reset or drop an existing database.

The committed migration order is:

```text
drizzle/0000_phase2.sql
drizzle/0001_phase3.sql
drizzle/0002_phase5_workspaces_channels.sql
drizzle/0003_phase6_file_notifications.sql
```

The migration journal is `drizzle/meta/_journal.json`. For a new clean database,
this is the reproducible migration procedure:

```bash
npm run db:migrate
```

Run it from an environment that has the intended `DATABASE_URL` and a verified
migration toolchain. The application container does not run migrations
automatically.

## 4. Configure application secrets

Set these production variables in the provider dashboard:

```dotenv
NODE_ENV="production"
DATABASE_URL="postgresql://<user>:<password>@<host>:<port>/<database>?sslmode=require"
ORIGIN="https://<provider-generated-domain>"
PORT="<provider-assigned-port>"
BETTER_AUTH_SECRET="<generated-32-byte-secret>"
ALLOWED_APP_ORIGINS="https://<provider-generated-domain>"
SOCKET_ALLOWED_ORIGINS="https://<provider-generated-domain>"
STORAGE_PROVIDER="s3"
S3_BUCKET="<bucket-name>"
S3_REGION="<region>"
S3_ENDPOINT="https://<s3-compatible-endpoint>"
S3_ACCESS_KEY_ID="<server-side-access-key-id>"
S3_SECRET_ACCESS_KEY="<server-side-secret-access-key>"
ATTACHMENT_MAX_BYTES="26214400"
```

Do not put real credentials in Git. After a provider-generated domain or custom
domain is assigned, update `ORIGIN`, `ALLOWED_APP_ORIGINS`, and
`SOCKET_ALLOWED_ORIGINS` to the final public HTTPS origin.

Generate `BETTER_AUTH_SECRET` locally:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## 5. Configure object storage

Provision a private bucket or equivalent S3-compatible object container.

- Keep the bucket private.
- Create server-only credentials with read/write access limited to the bucket.
- Set `STORAGE_PROVIDER=s3`.
- Set `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`,
  `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`.
- Do not expose object-storage credentials to browser code.

The application authorizes attachment access before generating a short-lived
download URL. Storage configuration has not been verified until real credentials
and connectivity are tested.

## 6. Configure HTTPS and WebSockets

Use a public HTTPS URL for `ORIGIN`.

Configure the reverse proxy or provider routing to:

- Forward normal HTTP requests to the Node.js process.
- Preserve `Upgrade` and `Connection` headers for `/socket.io/`.
- Route both SvelteKit and Socket.IO to the same process.
- Provide the provider-assigned port through `PORT`.

Do not add a second Socket.IO server or deploy it as a separate service.

## 7. Start the service

After migrations and environment variables are configured, start the provider
deployment. Verify logs show:

```text
Connectly listening on port <port>
```

Health check:

```bash
curl -i https://<public-domain>/health
```

Expected status:

- HTTP 200 with `{"status":"ok"}` means the process and database are reachable.
- HTTP 503 means the database health check failed.

The health endpoint does not expose database credentials or stack traces.

## 8. Docker deployment

The included Dockerfile:

- Builds the SvelteKit Node adapter in a build stage.
- Uses production dependencies in the runtime stage.
- Runs as a non-root `connectly` user.
- Exposes port 3000, with `PORT` still controlling runtime behavior.
- Includes a container health check for `/health`.

Build command:

```bash
docker build -t connectly .
```

## 9. Manual end-to-end verification

Use two accounts and test:

1. Registration and sign-in.
2. Profile and public discovery.
3. Contact request/accept and blocking behavior.
4. Direct and group conversation creation.
5. Message send/edit/delete/reaction/reply behavior.
6. Typing and read receipt updates.
7. WebSocket reconnection.
8. Attachment upload and download.
9. Denied access to private conversation attachments.
10. Workspace/channel membership where relevant.
11. Notification read/unread behavior.
12. Logout and protected-route access.

## 10. Deployment status

Completed:

- Public Node.js architecture is prepared.
- Production server and health endpoint are prepared.
- Docker configuration is prepared.
- Migration and environment procedures are documented.

Requires the developer:

- Hosting account and provider setup.
- Managed PostgreSQL credentials.
- Better Auth secret.
- Public HTTPS domain.
- S3-compatible bucket and credentials.

Not claimed until verified:

- A public URL.
- A successful database migration.
- Working S3 storage.
- Working public WebSockets.
- A live end-to-end registration/session test.
