import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createDirectConversation, createDirectSchema } from '#lib/server/conversations.ts';
import { ensureProfile } from '#lib/server/profiles.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	await ensureProfile(locals.user);
	return {};
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const targetUserId = form.get('targetUserId');
		if (typeof targetUserId !== 'string') return fail(400, { message: 'Select a user.' });
		try {
			const conversation = await createDirectConversation(
				locals.user.id,
				createDirectSchema.parse({ targetUserId })
			);
			redirect(303, `/app/messages/${conversation.id}`);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to create conversation.'
			});
		}
	}
};
