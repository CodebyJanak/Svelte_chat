import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createGroupConversation, createGroupSchema } from '#lib/server/conversations.ts';
import { db } from '#lib/server/db/index.ts';
import { userProfiles } from '#lib/server/db/schema.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const users = await db.select().from(userProfiles);
	return { users: users.filter((profile) => profile.userId !== locals.user?.id) };
};

export const actions: Actions = {
	create: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const name = form.get('name');
		const description = form.get('description');
		const memberIds = form
			.getAll('memberIds')
			.filter((value): value is string => typeof value === 'string');
		try {
			const conversation = await createGroupConversation(
				locals.user.id,
				createGroupSchema.parse({
					name,
					description,
					memberIds
				})
			);
			redirect(303, `/app/messages/${conversation.id}`);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to create group.'
			});
		}
	}
};
