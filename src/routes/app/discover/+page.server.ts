import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/auth.schema.ts';
import {
	sendContactRequest,
	setBlock,
	searchProfiles,
	searchSchema
} from '#lib/server/profiles.ts';

const searches = new Map<string, { count: number; resetAt: number }>();

function rateLimit(userId: string): boolean {
	const now = Date.now();
	const record = searches.get(userId);
	if (!record || record.resetAt < now) {
		searches.set(userId, { count: 1, resetAt: now + 60_000 });
		return true;
	}
	if (record.count >= 30) return false;
	record.count++;
	return true;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(302, '/auth/login');
	if (!rateLimit(locals.user.id))
		return { results: { items: [], page: 1, pageSize: 12, total: 0 }, rateLimited: true };

	const input = {
		q: url.searchParams.get('q') ?? '',
		page: url.searchParams.get('page') ?? '1',
		pageSize: '12',
		type: (url.searchParams.get('type') ?? 'all') as 'all' | 'username' | 'publicId' | 'email'
	};
	const results = await searchProfiles(
		locals.user.id,
		searchSchema.parse(input),
		async (email: string) => {
			const match = await db.query.user.findFirst({ where: eq(user.email, email.toLowerCase()) });
			return match?.id ?? null;
		}
	);
	return { results, rateLimited: false };
};

export const actions: Actions = {
	add: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const targetId = form.get('userId');
		if (typeof targetId !== 'string') return fail(400, { message: 'Invalid user.' });
		try {
			await sendContactRequest(locals.user.id, targetId);
			return { success: 'Contact request sent.' };
		} catch (error) {
			return fail(400, { message: error instanceof Error ? error.message : 'Request failed.' });
		}
	},
	block: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const targetId = (await request.formData()).get('userId');
		if (typeof targetId !== 'string') return fail(400, { message: 'Invalid user.' });
		try {
			await setBlock(locals.user.id, targetId, true);
			return { success: 'User blocked.' };
		} catch (error) {
			return fail(400, { message: error instanceof Error ? error.message : 'Block failed.' });
		}
	}
};
