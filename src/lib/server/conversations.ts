import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	conversationMembers,
	conversations,
	messages,
	userBlocks,
	userProfiles
} from './db/schema.ts';

export const createDirectSchema = z.object({
	targetUserId: z.string().uuid().or(z.string().min(1).max(128))
});

export const createGroupSchema = z.object({
	name: z.string().trim().min(2).max(80),
	description: z.string().trim().max(500).default(''),
	memberIds: z.array(z.string().min(1).max(128)).min(2).max(100)
});

export async function requireConversationMember(conversationId: string, userId: string) {
	const member = await db.query.conversationMembers.findFirst({
		where: and(
			eq(conversationMembers.conversationId, conversationId),
			eq(conversationMembers.userId, userId)
		)
	});
	if (!member) throw new Error('Conversation not found or access denied.');
	return member;
}

export async function getConversation(conversationId: string, userId: string) {
	await requireConversationMember(conversationId, userId);
	return db.query.conversations.findFirst({
		where: eq(conversations.id, conversationId)
	});
}

export async function isBlocked(a: string, b: string) {
	return db.query.userBlocks.findFirst({
		where: or(
			and(eq(userBlocks.blockerId, a), eq(userBlocks.blockedId, b)),
			and(eq(userBlocks.blockerId, b), eq(userBlocks.blockedId, a))
		)
	});
}

export async function createDirectConversation(
	actorId: string,
	input: z.infer<typeof createDirectSchema>
) {
	const parsed = createDirectSchema.parse(input);
	const target = await db.query.userProfiles.findFirst({
		where: or(
			eq(userProfiles.userId, parsed.targetUserId),
			eq(userProfiles.publicId, parsed.targetUserId),
			eq(userProfiles.username, parsed.targetUserId.toLowerCase().replace(/^@/, ''))
		)
	});
	const targetUserId = target?.userId;
	if (!targetUserId) throw new Error('User not found.');
	if (actorId === targetUserId) throw new Error('You cannot create a conversation with yourself.');
	if (await isBlocked(actorId, targetUserId)) throw new Error('Conversation is not allowed.');

	const pair = [actorId, targetUserId].sort();
	const directKey = `DIRECT:${pair[0]}:${pair[1]}`;

	return db.transaction(async (tx) => {
		const existing = await tx.query.conversations.findFirst({
			where: eq(conversations.directKey, directKey)
		});
		if (existing) {
			await requireConversationMember(existing.id, actorId);
			return existing;
		}

		const conversationId = randomUUID();
		const [conversation] = await tx
			.insert(conversations)
			.values({
				id: conversationId,
				type: 'DIRECT',
				directKey,
				createdBy: actorId
			})
			.onConflictDoNothing({ target: conversations.directKey })
			.returning();

		if (conversation) {
			await tx.insert(conversationMembers).values([
				{
					id: randomUUID(),
					conversationId,
					userId: actorId,
					role: 'MEMBER'
				},
				{
					id: randomUUID(),
					conversationId,
					userId: targetUserId,
					role: 'MEMBER'
				}
			]);
			return conversation;
		}
		const reused = await tx.query.conversations.findFirst({
			where: eq(conversations.directKey, directKey)
		});
		if (!reused) throw new Error('Unable to create conversation.');
		return reused;
	});
}

export async function createGroupConversation(
	actorId: string,
	input: z.infer<typeof createGroupSchema>
) {
	const parsed = createGroupSchema.parse(input);
	const memberIds = [...new Set(parsed.memberIds)].filter((id) => id !== actorId);
	if (memberIds.length < 2) throw new Error('Add at least two members.');
	if (memberIds.length !== parsed.memberIds.length - (parsed.memberIds.includes(actorId) ? 1 : 0)) {
		throw new Error('Duplicate member IDs are not allowed.');
	}
	for (const memberId of memberIds) {
		if (await isBlocked(actorId, memberId)) throw new Error('A blocked user cannot be added.');
		const profile = await db.query.userProfiles.findFirst({
			where: eq(userProfiles.userId, memberId)
		});
		if (!profile) throw new Error('One or more selected users do not exist.');
	}

	return db.transaction(async (tx) => {
		const conversationId = randomUUID();
		const [conversation] = await tx
			.insert(conversations)
			.values({
				id: conversationId,
				type: 'GROUP',
				name: parsed.name,
				description: parsed.description,
				createdBy: actorId
			})
			.returning();
		await tx.insert(conversationMembers).values([
			{
				id: randomUUID(),
				conversationId,
				userId: actorId,
				role: 'OWNER'
			},
			...memberIds.map((userId) => ({
				id: randomUUID(),
				conversationId,
				userId,
				role: 'MEMBER' as const
			}))
		]);
		return conversation;
	});
}

export async function listConversations(userId: string, limit = 30, offset = 0) {
	const memberships = await db
		.select({
			conversation: conversations,
			member: conversationMembers
		})
		.from(conversationMembers)
		.innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
		.where(eq(conversationMembers.userId, userId))
		.orderBy(desc(conversations.lastMessageAt), desc(conversations.updatedAt))
		.limit(Math.min(limit, 50))
		.offset(Math.max(offset, 0));

	return Promise.all(
		memberships.map(async ({ conversation, member }) => {
			const latest = await db.query.messages.findFirst({
				where: eq(messages.conversationId, conversation.id),
				orderBy: [desc(messages.createdAt)]
			});
			const unread = await db
				.select({ count: sql<number>`count(*)::int` })
				.from(messages)
				.where(
					and(
						eq(messages.conversationId, conversation.id),
						sql`${messages.senderId} <> ${userId}`,
						member.lastReadAt
							? sql`${messages.createdAt} > ${member.lastReadAt.toISOString()}::timestamp`
							: sql`true`
					)
				);

			let directProfile = null;
			if (conversation.type === 'DIRECT') {
				const other = await db
					.select({ membership: conversationMembers, profile: userProfiles })
					.from(conversationMembers)
					.innerJoin(userProfiles, eq(userProfiles.userId, conversationMembers.userId))
					.where(
						and(
							eq(conversationMembers.conversationId, conversation.id),
							sql`${conversationMembers.userId} <> ${userId}`
						)
					)
					.limit(1);
				directProfile = other[0]?.profile ?? null;
			}
			return {
				...conversation,
				latestMessage: latest
					? latest.deletedAt
						? { id: latest.id, content: 'Message deleted', createdAt: latest.createdAt }
						: { id: latest.id, content: latest.content, createdAt: latest.createdAt }
					: null,
				unreadCount: unread[0]?.count ?? 0,
				mutedAt: member.mutedAt,
				archivedAt: member.archivedAt,
				directProfile
			};
		})
	);
}

export async function updateGroup(
	conversationId: string,
	actorId: string,
	input: { name?: string; description?: string }
) {
	const member = await requireConversationMember(conversationId, actorId);
	if (member.role === 'MEMBER') throw new Error('Permission denied.');
	const parsed = z
		.object({
			name: z.string().trim().min(2).max(80).optional(),
			description: z.string().trim().max(500).optional()
		})
		.parse(input);
	const conversation = await db.query.conversations.findFirst({
		where: eq(conversations.id, conversationId)
	});
	if (!conversation || conversation.type !== 'GROUP') throw new Error('Group not found.');
	await db.update(conversations).set(parsed).where(eq(conversations.id, conversationId));
}

export async function addGroupMember(conversationId: string, actorId: string, targetId: string) {
	const actor = await requireConversationMember(conversationId, actorId);
	if (actor.role === 'MEMBER') throw new Error('Permission denied.');
	if (await isBlocked(actorId, targetId)) throw new Error('A blocked user cannot be added.');
	await db.transaction(async (tx) => {
		await tx
			.insert(conversationMembers)
			.values({
				id: randomUUID(),
				conversationId,
				userId: targetId,
				role: 'MEMBER'
			})
			.onConflictDoNothing();
	});
}

export async function removeGroupMember(conversationId: string, actorId: string, targetId: string) {
	const actor = await requireConversationMember(conversationId, actorId);
	if (actor.role === 'MEMBER') throw new Error('Permission denied.');
	const target = await requireConversationMember(conversationId, targetId);
	if (target.role === 'OWNER') throw new Error('Transfer ownership before removing the owner.');
	await db
		.delete(conversationMembers)
		.where(
			and(
				eq(conversationMembers.conversationId, conversationId),
				eq(conversationMembers.userId, targetId)
			)
		);
	const { removeUserFromConversationRoom } = await import('./socket/registry.ts');
	removeUserFromConversationRoom(conversationId, targetId);
}

export async function transferOwnership(conversationId: string, actorId: string, targetId: string) {
	const actor = await requireConversationMember(conversationId, actorId);
	if (actor.role !== 'OWNER') throw new Error('Only the owner can transfer ownership.');
	await requireConversationMember(conversationId, targetId);
	await db.transaction(async (tx) => {
		await tx
			.update(conversationMembers)
			.set({ role: 'MEMBER' })
			.where(
				and(
					eq(conversationMembers.conversationId, conversationId),
					eq(conversationMembers.userId, actorId)
				)
			);
		await tx
			.update(conversationMembers)
			.set({ role: 'OWNER' })
			.where(
				and(
					eq(conversationMembers.conversationId, conversationId),
					eq(conversationMembers.userId, targetId)
				)
			);
	});
}

export async function leaveGroup(conversationId: string, actorId: string) {
	const member = await requireConversationMember(conversationId, actorId);
	const conversation = await db.query.conversations.findFirst({
		where: eq(conversations.id, conversationId)
	});
	if (!conversation || conversation.type !== 'GROUP') throw new Error('Group not found.');
	if (member.role === 'OWNER') {
		const ownerCount = await db
			.select({ count: sql<number>`count(*)::int` })
			.from(conversationMembers)
			.where(
				and(
					eq(conversationMembers.conversationId, conversationId),
					eq(conversationMembers.role, 'OWNER')
				)
			);
		if ((ownerCount[0]?.count ?? 0) <= 1) {
			throw new Error('Transfer ownership before leaving.');
		}
	}
	await db
		.delete(conversationMembers)
		.where(
			and(
				eq(conversationMembers.conversationId, conversationId),
				eq(conversationMembers.userId, actorId)
			)
		);
	const { removeUserFromConversationRoom } = await import('./socket/registry.ts');
	removeUserFromConversationRoom(conversationId, actorId);
}
