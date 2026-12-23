import { redirect } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { contactRequests, userProfiles } from '#lib/server/db/schema.ts';
import { cancelContactRequest, respondToContactRequest } from '#lib/server/profiles.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const incoming = await db
		.select({ request: contactRequests, profile: userProfiles })
		.from(contactRequests)
		.innerJoin(userProfiles, eq(userProfiles.userId, contactRequests.requesterId))
		.where(
			and(eq(contactRequests.addresseeId, locals.user.id), eq(contactRequests.status, 'pending'))
		);
	const outgoing = await db
		.select({ request: contactRequests, profile: userProfiles })
		.from(contactRequests)
		.innerJoin(userProfiles, eq(userProfiles.userId, contactRequests.addresseeId))
		.where(
			and(eq(contactRequests.requesterId, locals.user.id), eq(contactRequests.status, 'pending'))
		);
	return { incoming, outgoing };
};

export const actions: Actions = {
	accept: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const id = (await request.formData()).get('requestId');
		if (typeof id === 'string') await respondToContactRequest(id, locals.user.id, true);
	},
	reject: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const id = (await request.formData()).get('requestId');
		if (typeof id === 'string') await respondToContactRequest(id, locals.user.id, false);
	},
	cancel: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const id = (await request.formData()).get('requestId');
		if (typeof id === 'string') await cancelContactRequest(id, locals.user.id);
	}
};
