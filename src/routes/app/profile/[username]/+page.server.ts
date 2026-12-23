import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { userProfiles, userPresence } from '#lib/server/db/schema.ts';
import { setBlock } from '#lib/server/profiles.ts';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) error(401, 'Authentication required.');
	const profile = await db.query.userProfiles.findFirst({
		where: eq(userProfiles.username, params.username.toLowerCase())
	});
	if (!profile || (!profile.discoveryEnabled && profile.userId !== locals.user.id)) {
		error(404, 'Profile not found.');
	}
	const presence = await db.query.userPresence.findFirst({
		where: eq(userPresence.userId, profile.userId)
	});
	return {
		profile,
		presence: presence?.actualStatus ?? 'offline',
		ownProfile: profile.userId === locals.user.id
	};
};

export const actions: Actions = {
	block: async ({ locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const profile = await db.query.userProfiles.findFirst({
			where: eq(userProfiles.username, params.username.toLowerCase())
		});
		if (!profile) error(404, 'Profile not found.');
		await setBlock(locals.user.id, profile.userId, true);
		redirect(303, '/app/blocked');
	}
};
