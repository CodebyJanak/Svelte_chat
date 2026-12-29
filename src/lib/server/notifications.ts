import { randomUUID } from 'node:crypto';
import { and, desc, eq, ne, or, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	conversationMembers,
	conversations,
	messages,
	notificationPreferences,
	notifications,
	userBlocks,
	userProfiles,
	workspaceInvitations
} from './db/schema.ts';

async function isBlocked(a: string, b: string) {
	return db.query.userBlocks.findFirst({
		where: or(
			and(eq(userBlocks.blockerId, a), eq(userBlocks.blockedId, b)),
			and(eq(userBlocks.blockerId, b), eq(userBlocks.blockedId, a))
		)
	});
}

async function getPreferences(userId: string) {
	let preferences = await db.query.notificationPreferences.findFirst({
		where: eq(notificationPreferences.userId, userId)
	});
	if (!preferences) {
		const [created] = await db
			.insert(notificationPreferences)
			.values({ userId })
			.onConflictDoNothing()
			.returning();
		preferences =
			created ??
			(await db.query.notificationPreferences.findFirst({
				where: eq(notificationPreferences.userId, userId)
			}));
	}
	return preferences;
}

export async function createMessageNotifications(
	conversationId: string,
	messageId: string,
	actorId: string
) {
	const conversation = await db.query.conversations.findFirst({
		where: eq(conversations.id, conversationId)
	});
	const message = await db.query.messages.findFirst({ where: eq(messages.id, messageId) });
	if (!conversation || !message) return;
	const recipients = await db
		.select({ userId: conversationMembers.userId })
		.from(conversationMembers)
		.where(
			and(
				eq(conversationMembers.conversationId, conversationId),
				ne(conversationMembers.userId, actorId)
			)
		);
	const replyTarget = message.replyToMessageId
		? await db.query.messages.findFirst({ where: eq(messages.id, message.replyToMessageId) })
		: null;
	const mentions = [...message.content.matchAll(/(?:^|\s)@([A-Za-z0-9_]{3,30})/g)].map(
		(match) => match[1].toLowerCase()
	);

	for (const recipient of recipients) {
		if (await isBlocked(actorId, recipient.userId)) continue;
		const profile = await db.query.userProfiles.findFirst({
			where: eq(userProfiles.userId, recipient.userId)
		});
		const preferences = await getPreferences(recipient.userId);
		let type: (typeof notifications.$inferInsert)['type'] | null = null;
		if (replyTarget?.senderId === recipient.userId && preferences.replies) type = 'REPLY';
		else if (
			profile &&
			mentions.includes(profile.username.toLowerCase()) &&
			preferences.mentions
		)
			type = 'MENTION';
		else if (conversation.type === 'DIRECT' && preferences.directMessages)
			type = 'DIRECT_MESSAGE';
		else if (conversation.type === 'GROUP' && preferences.groupMessages)
			type = 'GROUP_MESSAGE';
		else if (conversation.type === 'CHANNEL' && preferences.channelMessages)
			type = 'CHANNEL_MESSAGE';
		if (!type) continue;
		await db
			.insert(notifications)
			.values({
				id: randomUUID(),
				recipientId: recipient.userId,
				actorId,
				type,
				conversationId,
				messageId
			})
			.onConflictDoNothing();
	}
}

export async function createWorkspaceInvitationNotification(
	workspaceId: string,
	invitationId: string,
	actorId: string,
	recipientId: string
) {
	const preferences = await getPreferences(recipientId);
	if (!preferences.workspaceInvitations) return;
	await db
		.insert(notifications)
		.values({
			id: randomUUID(),
			recipientId,
			actorId,
			type: 'WORKSPACE_INVITATION',
			workspaceId,
			invitationId
		})
		.onConflictDoNothing();
}

export async function createWorkspaceMembershipNotification(
	workspaceId: string,
	actorId: string,
	recipientId: string,
	invitationId?: string
) {
	await db
		.insert(notifications)
		.values({
			id: randomUUID(),
			recipientId,
			actorId,
			type: 'WORKSPACE_MEMBERSHIP',
			workspaceId,
			invitationId: invitationId ?? null
		})
		.onConflictDoNothing();
}

export async function listNotifications(userId: string, limit = 30, cursor?: string) {
	const safeLimit = Math.min(Math.max(limit, 1), 50);
	let where = eq(notifications.recipientId, userId);
	if (cursor) {
		try {
			const [createdAt, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
			const date = new Date(createdAt);
			if (!id || Number.isNaN(date.getTime())) throw new Error();
			where = and(
				eq(notifications.recipientId, userId),
				or(
					sql`${notifications.createdAt} < ${date.toISOString()}::timestamp`,
					and(
						eq(notifications.createdAt, date),
						sql`${notifications.id} < ${id}`
					)
				)
			)!;
		} catch {
			throw new Error('Invalid pagination cursor.');
		}
	}
	const rows = await db
		.select()
		.from(notifications)
		.where(where)
		.orderBy(desc(notifications.createdAt), desc(notifications.id))
		.limit(safeLimit + 1);
	const hasMore = rows.length > safeLimit;
	const items = rows.slice(0, safeLimit);
	const last = items.at(-1);
	return {
		items,
		nextCursor:
			hasMore && last
				? Buffer.from(`${last.createdAt.toISOString()}|${last.id}`).toString('base64url')
				: null
	};
}

export async function getUnreadNotificationCount(userId: string) {
	const [row] = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(notifications)
		.where(and(eq(notifications.recipientId, userId), eq(notifications.isRead, false)));
	return row?.count ?? 0;
}

export async function markNotificationRead(notificationId: string, userId: string) {
	await db
		.update(notifications)
		.set({ isRead: true, readAt: new Date() })
		.where(and(eq(notifications.id, notificationId), eq(notifications.recipientId, userId)));
}

export async function markAllNotificationsRead(userId: string) {
	await db
		.update(notifications)
		.set({ isRead: true, readAt: new Date() })
		.where(and(eq(notifications.recipientId, userId), eq(notifications.isRead, false)));
}

export async function getNotificationPreferences(userId: string) {
	return getPreferences(userId);
}

export async function updateNotificationPreferences(
	userId: string,
	input: Partial<{
		directMessages: boolean;
		groupMessages: boolean;
		channelMessages: boolean;
		mentions: boolean;
		replies: boolean;
		workspaceInvitations: boolean;
	}>
) {
	await getPreferences(userId);
	await db
		.update(notificationPreferences)
		.set({ ...input, updatedAt: new Date() })
		.where(eq(notificationPreferences.userId, userId));
	return getPreferences(userId);
}
