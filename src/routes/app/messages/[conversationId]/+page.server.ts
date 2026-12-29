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
import {
	checkUploadRateLimit,
	deleteAttachment,
	uploadAttachment
} from '#lib/server/attachments.ts';
import { ATTACHMENTS_DISABLED_MESSAGE, isAttachmentStorageEnabled } from '#lib/server/storage.ts';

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
	return {
		conversation,
		members,
		member,
		history,
		attachmentsEnabled: isAttachmentStorageEnabled()
	};
};

export const actions: Actions = {
	send: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const content = form.get('content');
		const replyToMessageId = form.get('replyToMessageId');
		const files = form
			.getAll('attachments')
			.filter((value): value is File => value instanceof File && value.size > 0);
		try {
			if (files.length > 0 && !isAttachmentStorageEnabled()) {
				throw new Error(ATTACHMENTS_DISABLED_MESSAGE);
			}
			if (files.length > 5) throw new Error('A message can include up to 5 attachments.');
			if ((typeof content !== 'string' || content.trim().length === 0) && files.length === 0)
				throw new Error('Write a message or choose a file.');
			if (files.length > 0 && !checkUploadRateLimit(locals.user.id))
				throw new Error('Upload rate limit exceeded. Try again later.');
			const message = await sendMessage(params.conversationId, locals.user.id, {
				content: typeof content === 'string' ? content : '',
				replyToMessageId:
					typeof replyToMessageId === 'string' && replyToMessageId ? replyToMessageId : undefined
			});
			for (const file of files) {
				await uploadAttachment(params.conversationId, message.id, locals.user.id, file);
			}
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to send message.'
			});
		}
	},
	attachmentDelete: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const attachmentId = (await request.formData()).get('attachmentId');
		if (typeof attachmentId !== 'string') return fail(400, { message: 'Invalid attachment.' });
		try {
			await deleteAttachment(attachmentId, locals.user.id);
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to remove attachment.'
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
