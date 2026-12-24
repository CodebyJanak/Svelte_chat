import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { conversationMembers, userProfiles } from '#lib/server/db/schema.ts';
import {
	addGroupMember,
	getConversation,
	leaveGroup,
	removeGroupMember,
	transferOwnership,
	updateGroup
} from '#lib/server/conversations.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const conversation = await getConversation(params.conversationId, locals.user.id);
	if (!conversation || conversation.type !== 'GROUP')
		redirect(303, `/app/messages/${params.conversationId}`);
	const members = await db
		.select({ member: conversationMembers, profile: userProfiles })
		.from(conversationMembers)
		.innerJoin(userProfiles, eq(userProfiles.userId, conversationMembers.userId))
		.where(eq(conversationMembers.conversationId, params.conversationId));
	const users = await db.select().from(userProfiles);
	const memberIds = new Set(members.map((item) => item.profile.userId));
	return {
		conversation,
		members,
		availableUsers: users.filter((profile) => !memberIds.has(profile.userId))
	};
};

export const actions: Actions = {
	update: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const name = form.get('name');
		const description = form.get('description');
		try {
			await updateGroup(params.conversationId, locals.user.id, {
				name: typeof name === 'string' ? name : undefined,
				description: typeof description === 'string' ? description : undefined
			});
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to update group.'
			});
		}
	},
	add: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const targetId = (await request.formData()).get('targetId');
		if (typeof targetId !== 'string') return fail(400, { message: 'Select a user.' });
		try {
			await addGroupMember(params.conversationId, locals.user.id, targetId);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to add member.'
			});
		}
	},
	remove: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const targetId = (await request.formData()).get('targetId');
		if (typeof targetId !== 'string') return fail(400, { message: 'Invalid member.' });
		try {
			await removeGroupMember(params.conversationId, locals.user.id, targetId);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to remove member.'
			});
		}
	},
	transfer: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const targetId = (await request.formData()).get('targetId');
		if (typeof targetId !== 'string') return fail(400, { message: 'Invalid member.' });
		try {
			await transferOwnership(params.conversationId, locals.user.id, targetId);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to transfer ownership.'
			});
		}
	},
	leave: async ({ locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		try {
			await leaveGroup(params.conversationId, locals.user.id);
			redirect(303, '/app/messages');
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to leave group.'
			});
		}
	}
};
