import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listConversations } from '#lib/server/conversations.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return { conversations: await listConversations(locals.user.id) };
};
