import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	conversationMembers,
	conversations,
	messages,
	messageReactions,
	userProfiles
} from './db/schema.ts';
import { requireConversationMember } from './conversations.ts';

export const sendMessageSchema = z.object({
	content: z.string().trim().min(1).max(4000),
	replyToMessageId: z.string().min(1).max(128).optional()
});

export const editMessageSchema = z.object({
	content: z.string().trim().min(1).max(4000)
});

export const reactionSchema = z.object({
	emoji: z.string().trim().min(1).max(32)
});

export function encodeCursor(createdAt: Date, id: string): string {
	return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url');
}

export function decodeCursor(cursor: string): { createdAt: Date; id: string } | null {
	try {
		const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
		const date = new Date(createdAt);
		if (!id || Number.isNaN(date.getTime())) return null;
		return { createdAt: date, id };
	} catch {
		return null;
	}
}

export async function sendMessage(
	conversationId: string,
	senderId: string,
	input: z.infer<typeof sendMessageSchema>
) {
	await requireConversationMember(conversationId, senderId);
	const parsed = sendMessageSchema.parse(input);
	if (parsed.replyToMessageId) {
		const reply = await db.query.messages.findFirst({
			where: and(
				eq(messages.id, parsed.replyToMessageId),
				eq(messages.conversationId, conversationId)
			)
		});
		if (!reply) throw new Error('Reply target is not in this conversation.');
	}

	return db.transaction(async (tx) => {
		const id = randomUUID();
		const now = new Date();
		const [message] = await tx
			.insert(messages)
			.values({
				id,
				conversationId,
				senderId,
				content: parsed.content,
				replyToMessageId: parsed.replyToMessageId ?? null,
				messageType: 'TEXT'
			})
			.returning();
		await tx
			.update(conversationMembers)
			.set({ lastReadAt: now })
			.where(
				and(
					eq(conversationMembers.conversationId, conversationId),
					eq(conversationMembers.userId, senderId)
				)
			);
		await tx
			.update(conversations)
			.set({ lastMessageAt: now, updatedAt: now })
			.where(eq(conversations.id, conversationId));
		return message;
	});
}

export async function getMessages(
	conversationId: string,
	userId: string,
	cursor?: string,
	limit = 30
) {
	await requireConversationMember(conversationId, userId);
	const safeLimit = Math.min(Math.max(limit, 1), 50);
	const decoded = cursor ? decodeCursor(cursor) : null;
	if (cursor && !decoded) throw new Error('Invalid pagination cursor.');

	const where = decoded
		? and(
				eq(messages.conversationId, conversationId),
				or(
					lt(messages.createdAt, decoded.createdAt),
					and(eq(messages.createdAt, decoded.createdAt), lt(messages.id, decoded.id))
				)
			)
		: eq(messages.conversationId, conversationId);

	const rows = await db
		.select({
			message: messages,
			sender: userProfiles
		})
		.from(messages)
		.innerJoin(userProfiles, eq(userProfiles.userId, messages.senderId))
		.where(where)
		.orderBy(desc(messages.createdAt), desc(messages.id))
		.limit(safeLimit + 1);

	const hasMore = rows.length > safeLimit;
	const page = rows.slice(0, safeLimit);
	const result = await Promise.all(
		page.map(async ({ message, sender }) => {
			let replyPreview = null;
			if (message.replyToMessageId) {
				const reply = await db
					.select({ message: messages, sender: userProfiles })
					.from(messages)
					.innerJoin(userProfiles, eq(userProfiles.userId, messages.senderId))
					.where(eq(messages.id, message.replyToMessageId))
					.limit(1);
				const row = reply[0];
				if (row) {
					replyPreview = {
						id: row.message.id,
						content: row.message.deletedAt ? 'Message deleted' : row.message.content,
						senderName: row.sender.displayName,
						deleted: !!row.message.deletedAt
					};
				}
			}
			const reactions = await db
				.select({
					emoji: messageReactions.emoji,
					count: sql<number>`count(*)::int`
				})
				.from(messageReactions)
				.where(eq(messageReactions.messageId, message.id))
				.groupBy(messageReactions.emoji);
			return {
				...message,
				content: message.deletedAt ? 'Message deleted' : message.content,
				sender: {
					id: sender.userId,
					displayName: sender.displayName,
					username: sender.username,
					avatarUrl: sender.avatarUrl
				},
				replyPreview,
				reactions
			};
		})
	);
	const last = page.at(-1);
	return {
		items: result,
		nextCursor: hasMore && last ? encodeCursor(last.message.createdAt, last.message.id) : null
	};
}

export async function getMessagesAfter(
	conversationId: string,
	userId: string,
	afterCreatedAt: Date,
	afterId: string,
	limit = 50
) {
	await requireConversationMember(conversationId, userId);
	const safeLimit = Math.min(Math.max(limit, 1), 50);
	const rows = await db
		.select({
			message: messages,
			sender: userProfiles
		})
		.from(messages)
		.innerJoin(userProfiles, eq(userProfiles.userId, messages.senderId))
		.where(
			and(
				eq(messages.conversationId, conversationId),
				or(
					sql`${messages.createdAt} > ${afterCreatedAt.toISOString()}::timestamp`,
					and(
						sql`${messages.createdAt} = ${afterCreatedAt.toISOString()}::timestamp`,
						sql`${messages.id} > ${afterId}`
					)
				)
			)
		)
		.orderBy(desc(messages.createdAt), desc(messages.id))
		.limit(safeLimit);

	return rows.reverse().map(({ message, sender }) => ({
		...message,
		content: message.deletedAt ? 'Message deleted' : message.content,
		sender: {
			id: sender.userId,
			displayName: sender.displayName,
			username: sender.username,
			avatarUrl: sender.avatarUrl
		},
		reactions: []
	}));
}

export async function editMessage(
	messageId: string,
	actorId: string,
	input: z.infer<typeof editMessageSchema>
) {
	const parsed = editMessageSchema.parse(input);
	const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) });
	if (!message) throw new Error('Message not found.');
	await requireConversationMember(message.conversationId, actorId);
	if (message.senderId !== actorId) throw new Error('You can only edit your own messages.');
	if (message.deletedAt) throw new Error('Deleted messages cannot be edited.');
	const [updated] = await db
		.update(messages)
		.set({ content: parsed.content, editedAt: new Date() })
		.where(eq(messages.id, messageId))
		.returning();
	return updated;
}

export async function deleteMessage(messageId: string, actorId: string) {
	const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) });
	if (!message) throw new Error('Message not found.');
	const membership = await requireConversationMember(message.conversationId, actorId);
	if (message.senderId !== actorId && membership.role === 'MEMBER') {
		throw new Error('You can only delete your own messages.');
	}
	const [deleted] = await db
		.update(messages)
		.set({ deletedAt: new Date() })
		.where(eq(messages.id, messageId))
		.returning();
	return deleted;
}

export async function addReaction(
	messageId: string,
	actorId: string,
	input: z.infer<typeof reactionSchema>
) {
	const parsed = reactionSchema.parse(input);
	const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) });
	if (!message) throw new Error('Message not found.');
	await requireConversationMember(message.conversationId, actorId);
	if (message.deletedAt) throw new Error('Cannot react to a deleted message.');
	await db
		.insert(messageReactions)
		.values({ id: randomUUID(), messageId, userId: actorId, emoji: parsed.emoji })
		.onConflictDoNothing();
}

export async function removeReaction(messageId: string, actorId: string, emoji: string) {
	const parsed = reactionSchema.parse({ emoji });
	const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) });
	if (!message) throw new Error('Message not found.');
	await requireConversationMember(message.conversationId, actorId);
	await db
		.delete(messageReactions)
		.where(
			and(
				eq(messageReactions.messageId, messageId),
				eq(messageReactions.userId, actorId),
				eq(messageReactions.emoji, parsed.emoji)
			)
		);
}

export async function markConversationRead(conversationId: string, actorId: string) {
	await requireConversationMember(conversationId, actorId);
	await db
		.update(conversationMembers)
		.set({ lastReadAt: new Date() })
		.where(
			and(
				eq(conversationMembers.conversationId, conversationId),
				eq(conversationMembers.userId, actorId)
			)
		);
}
