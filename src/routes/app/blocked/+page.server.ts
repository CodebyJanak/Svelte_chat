import { redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { userBlocks, userProfiles } from '#lib/server/db/schema.ts';
import { setBlock } from '#lib/server/profiles.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const blocks = await db
		.select({ block: userBlocks, profile: userProfiles })
		.from(userBlocks)
		.innerJoin(userProfiles, eq(userProfiles.userId, userBlocks.blockedId))
		.where(eq(userBlocks.blockerId, locals.user.id));
	return { blocks };
};

export const actions: Actions = {
	unblock: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const userId = (await request.formData()).get('userId');
		if (typeof userId === 'string') await setBlock(locals.user.id, userId, false);
	}
};
