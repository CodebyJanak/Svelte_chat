import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { ensureProfile } from '#lib/server/profiles.ts';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const profile = await ensureProfile(locals.user);
	return { user: locals.user, profile };
};
