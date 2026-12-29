import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';

const ORIGIN = process.env.ORIGIN;
const BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET;
const allowedOrigins = (
	process.env.ALLOWED_APP_ORIGINS ??
	process.env.SOCKET_ALLOWED_ORIGINS ??
	ORIGIN ??
	''
)
	.split(',')
	.map((value) => value.trim())
	.filter(Boolean);

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	trustedOrigins: [...new Set([...(ORIGIN ? [ORIGIN] : []), ...allowedOrigins])],
	database: drizzleAdapter(db, { provider: 'pg' }),
	emailAndPassword: { enabled: true },
	plugins: [
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});
