import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { conversationMembers, userProfiles } from '#lib/server/db/schema.ts';
import { getConversation, requireConversationMember } from '#lib/server/conversations.ts';
import {
	addReaction,
	deleteMessage,
	editMessage,
	getMessages,
	markConversationRead,
	removeReaction,
	sendMessage
} from '#lib/server/messages.ts';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const conversation = await getConversation(params.conversationId, locals.user.id);
	const member = await requireConversationMember(params.conversationId, locals.user.id);
	const members = await db
		.select({ member: conversationMembers, profile: userProfiles })
		.from(conversationMembers)
		.innerJoin(userProfiles, eq(userProfiles.userId, conversationMembers.userId))
		.where(eq(conversationMembers.conversationId, params.conversationId));
	const history = await getMessages(
		params.conversationId,
		locals.user.id,
		url.searchParams.get('cursor') ?? undefined
	);
	await markConversationRead(params.conversationId, locals.user.id);
	return { conversation, members, member, history };
};

export const actions: Actions = {
	send: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const content = form.get('content');
		const replyToMessageId = form.get('replyToMessageId');
		try {
			await sendMessage(params.conversationId, locals.user.id, {
				content: typeof content === 'string' ? content : '',
				replyToMessageId:
					typeof replyToMessageId === 'string' && replyToMessageId ? replyToMessageId : undefined
			});
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to send message.'
			});
		}
	},
	edit: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const messageId = form.get('messageId');
		const content = form.get('content');
		if (typeof messageId !== 'string' || typeof content !== 'string')
			return fail(400, { message: 'Invalid message.' });
		try {
			await editMessage(messageId, locals.user.id, { content });
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to edit message.'
			});
		}
	},
	delete: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const messageId = (await request.formData()).get('messageId');
		if (typeof messageId !== 'string') return fail(400, { message: 'Invalid message.' });
		try {
			await deleteMessage(messageId, locals.user.id);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to delete message.'
			});
		}
	},
	react: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const messageId = form.get('messageId');
		const emoji = form.get('emoji');
		if (typeof messageId !== 'string' || typeof emoji !== 'string')
			return fail(400, { message: 'Invalid reaction.' });
		try {
			await addReaction(messageId, locals.user.id, { emoji });
		} catch (error) {
			return fail(400, { message: error instanceof Error ? error.message : 'Unable to react.' });
		}
	},
	removeReaction: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const messageId = form.get('messageId');
		const emoji = form.get('emoji');
		if (typeof messageId !== 'string' || typeof emoji !== 'string')
			return fail(400, { message: 'Invalid reaction.' });
		try {
			await removeReaction(messageId, locals.user.id, emoji);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to remove reaction.'
			});
		}
	}
};
