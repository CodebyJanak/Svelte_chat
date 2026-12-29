import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	channelMembers,
	channels,
	conversationMembers,
	conversations,
	userProfiles,
	workspaceInvitations,
	workspaceMembers,
	workspaces
} from './db/schema.ts';
import {
	createWorkspaceInvitationNotification,
	createWorkspaceMembershipNotification
} from './notifications.ts';

const nameSchema = z.string().trim().min(2).max(80);

export const createWorkspaceSchema = z.object({
	name: nameSchema,
	description: z.string().trim().max(500).default('')
});

export const updateWorkspaceSchema = z.object({
	name: nameSchema.optional(),
	description: z.string().trim().max(500).optional()
});

export const createChannelSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2)
		.max(80)
		.regex(/^[a-z0-9][a-z0-9-]*$/, 'Use lowercase letters, numbers, and hyphens.'),
	description: z.string().trim().max(500).default(''),
	type: z.enum(['PUBLIC', 'PRIVATE'])
});

export function slugify(value: string) {
	return value
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/g, '');
}

async function uniqueSlug(base: string) {
	const fallback = base || 'workspace';
	for (let i = 0; i < 20; i++) {
		const candidate = i === 0 ? fallback : `${fallback}-${i + 1}`;
		const existing = await db.query.workspaces.findFirst({
			where: eq(workspaces.slug, candidate)
		});
		if (!existing) return candidate;
	}
	return `${fallback}-${randomUUID().slice(0, 8)}`;
}

export async function requireWorkspaceMember(workspaceId: string, userId: string) {
	const member = await db.query.workspaceMembers.findFirst({
		where: and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId))
	});
	if (!member) throw new Error('Workspace not found or access denied.');
	return member;
}

export async function requireWorkspaceManager(workspaceId: string, userId: string) {
	const member = await requireWorkspaceMember(workspaceId, userId);
	if (member.role === 'MEMBER') throw new Error('Permission denied.');
	return member;
}

export async function createWorkspace(
	actorId: string,
	input: z.infer<typeof createWorkspaceSchema>
) {
	const parsed = createWorkspaceSchema.parse(input);
	return db.transaction(async (tx) => {
		const id = randomUUID();
		const slug = await uniqueSlug(slugify(parsed.name));
		const [workspace] = await tx
			.insert(workspaces)
			.values({
				id,
				name: parsed.name,
				slug,
				description: parsed.description,
				ownerId: actorId
			})
			.returning();
		if (!workspace) throw new Error('Unable to create workspace.');
		await tx.insert(workspaceMembers).values({
			id: randomUUID(),
			workspaceId: id,
			userId: actorId,
			role: 'OWNER',
			invitedBy: null
		});

		const conversationId = randomUUID();
		const channelId = randomUUID();
		await tx.insert(conversations).values({
			id: conversationId,
			type: 'CHANNEL',
			name: 'general',
			description: 'General workspace conversation',
			createdBy: actorId
		});
		await tx.insert(conversationMembers).values({
			id: randomUUID(),
			conversationId,
			userId: actorId,
			role: 'MEMBER'
		});
		await tx.insert(channels).values({
			id: channelId,
			workspaceId: id,
			conversationId,
			name: 'general',
			description: 'General workspace conversation',
			type: 'PUBLIC',
			position: 0,
			createdBy: actorId
		});
		await tx.insert(channelMembers).values({
			id: randomUUID(),
			channelId,
			userId: actorId,
			addedBy: actorId
		});
		return workspace;
	});
}

export async function updateWorkspace(
	workspaceId: string,
	actorId: string,
	input: z.infer<typeof updateWorkspaceSchema>
) {
	await requireWorkspaceManager(workspaceId, actorId);
	const parsed = updateWorkspaceSchema.parse(input);
	await db.update(workspaces).set(parsed).where(eq(workspaces.id, workspaceId));
	return db.query.workspaces.findFirst({ where: eq(workspaces.id, workspaceId) });
}

export async function listWorkspaceChannels(workspaceId: string, userId: string) {
	await requireWorkspaceMember(workspaceId, userId);
	const workspaceMember = await db.query.workspaceMembers.findFirst({
		where: and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId))
	});
	if (!workspaceMember) throw new Error('Workspace not found or access denied.');
	const rows = await db
		.select({ channel: channels })
		.from(channels)
		.leftJoin(
			channelMembers,
			and(eq(channelMembers.channelId, channels.id), eq(channelMembers.userId, userId))
		)
		.where(
			and(
				eq(channels.workspaceId, workspaceId),
				or(
					eq(channels.type, 'PUBLIC'),
					and(eq(channels.type, 'PRIVATE'), eq(channelMembers.userId, userId))
				)
			)
		)
		.orderBy(channels.position, channels.name);
	return rows.map((row) => row.channel);
}

export async function joinWorkspace(workspaceId: string, userId: string) {
	const workspace = await db.query.workspaces.findFirst({ where: eq(workspaces.id, workspaceId) });
	if (!workspace) throw new Error('Workspace not found.');
	await db
		.insert(workspaceMembers)
		.values({
			id: randomUUID(),
			workspaceId,
			userId,
			role: 'MEMBER',
			invitedBy: null
		})
		.onConflictDoNothing();
}

export async function inviteToWorkspace(
	workspaceId: string,
	actorId: string,
	input: { invitedUserId?: string; expiresInHours?: number }
) {
	await requireWorkspaceManager(workspaceId, actorId);
	const parsed = z
		.object({
			invitedUserId: z.string().min(1).max(128).optional(),
			expiresInHours: z.number().int().min(1).max(720).default(168)
		})
		.parse(input);
	if (!parsed.invitedUserId) throw new Error('An invited user ID is required.');
	const profile = await db.query.userProfiles.findFirst({
		where: eq(userProfiles.userId, parsed.invitedUserId)
	});
	if (!profile) throw new Error('Invited user not found.');
	const existingMember = await db.query.workspaceMembers.findFirst({
		where: and(
			eq(workspaceMembers.workspaceId, workspaceId),
			eq(workspaceMembers.userId, parsed.invitedUserId)
		)
	});
	if (existingMember) throw new Error('User is already a workspace member.');

	const rawToken = randomBytes(32).toString('base64url');
	const tokenHash = createHash('sha256').update(rawToken).digest('hex');
	const [invitation] = await db
		.insert(workspaceInvitations)
		.values({
			id: randomUUID(),
			workspaceId,
			invitedBy: actorId,
			invitedUserId: parsed.invitedUserId,
			invitationTokenHash: tokenHash,
			status: 'PENDING',
			expiresAt: new Date(Date.now() + parsed.expiresInHours * 60 * 60 * 1000)
		})
		.returning();
	await createWorkspaceInvitationNotification(
		workspaceId,
		invitation.id,
		actorId,
		parsed.invitedUserId
	);
	return { invitation, token: rawToken };
}

export async function acceptWorkspaceInvitation(invitationId: string, userId: string) {
	const result = await db.transaction(async (tx) => {
		const invitation = await tx.query.workspaceInvitations.findFirst({
			where: eq(workspaceInvitations.id, invitationId)
		});
		if (!invitation) throw new Error('Invitation not found.');
		if (
			invitation.status !== 'PENDING' ||
			(invitation.invitedUserId && invitation.invitedUserId !== userId) ||
			invitation.expiresAt <= new Date()
		) {
			throw new Error('Invitation is invalid or expired.');
		}
		await tx
			.insert(workspaceMembers)
			.values({
				id: randomUUID(),
				workspaceId: invitation.workspaceId,
				userId,
				role: 'MEMBER',
				invitedBy: invitation.invitedBy
			})
			.onConflictDoNothing();
		await tx
			.update(workspaceInvitations)
			.set({ status: 'ACCEPTED', acceptedAt: new Date() })
			.where(
				and(eq(workspaceInvitations.id, invitationId), eq(workspaceInvitations.status, 'PENDING'))
			);
		return invitation;
	});
	await createWorkspaceMembershipNotification(
		result.workspaceId,
		userId,
		result.invitedBy,
		result.id
	);
	return result;
}

export async function revokeWorkspaceInvitation(
	workspaceId: string,
	invitationId: string,
	actorId: string
) {
	await requireWorkspaceManager(workspaceId, actorId);
	await db
		.update(workspaceInvitations)
		.set({ status: 'REVOKED' })
		.where(
			and(
				eq(workspaceInvitations.id, invitationId),
				eq(workspaceInvitations.workspaceId, workspaceId)
			)
		);
}

export async function createChannel(
	workspaceId: string,
	actorId: string,
	input: z.infer<typeof createChannelSchema>
) {
	await requireWorkspaceManager(workspaceId, actorId);
	const parsed = createChannelSchema.parse(input);
	return db.transaction(async (tx) => {
		const conversationId = randomUUID();
		const channelId = randomUUID();
		await tx.insert(conversations).values({
			id: conversationId,
			type: 'CHANNEL',
			name: parsed.name,
			description: parsed.description,
			createdBy: actorId
		});
		await tx.insert(conversationMembers).values({
			id: randomUUID(),
			conversationId,
			userId: actorId,
			role: 'MEMBER'
		});
		const positionRows = await tx
			.select({ max: sql<number>`coalesce(max(${channels.position}), -1)::int` })
			.from(channels)
			.where(eq(channels.workspaceId, workspaceId));
		await tx.insert(channels).values({
			id: channelId,
			workspaceId,
			conversationId,
			name: parsed.name,
			description: parsed.description,
			type: parsed.type,
			position: (positionRows[0]?.max ?? -1) + 1,
			createdBy: actorId
		});
		await tx.insert(channelMembers).values({
			id: randomUUID(),
			channelId,
			userId: actorId,
			addedBy: actorId
		});
		return tx.query.channels.findFirst({ where: eq(channels.id, channelId) });
	});
}

export async function requireChannelAccess(channelId: string, userId: string) {
	const channel = await db.query.channels.findFirst({ where: eq(channels.id, channelId) });
	if (!channel) throw new Error('Channel not found.');
	await requireWorkspaceMember(channel.workspaceId, userId);
	if (channel.type === 'PUBLIC') {
		const membership = await db.query.channelMembers.findFirst({
			where: and(eq(channelMembers.channelId, channelId), eq(channelMembers.userId, userId))
		});
		if (!membership) throw new Error('Channel not found or access denied.');
		return channel;
	}
	const membership = await db.query.channelMembers.findFirst({
		where: and(eq(channelMembers.channelId, channelId), eq(channelMembers.userId, userId))
	});
	if (!membership) throw new Error('Channel not found or access denied.');
	return channel;
}

export async function joinPublicChannel(channelId: string, userId: string) {
	return db.transaction(async (tx) => {
		const channel = await tx.query.channels.findFirst({ where: eq(channels.id, channelId) });
		if (!channel || channel.type !== 'PUBLIC') throw new Error('Public channel not found.');
		await requireWorkspaceMember(channel.workspaceId, userId);
		await tx
			.insert(channelMembers)
			.values({ id: randomUUID(), channelId, userId, addedBy: userId })
			.onConflictDoNothing();
		await tx
			.insert(conversationMembers)
			.values({
				id: randomUUID(),
				conversationId: channel.conversationId,
				userId,
				role: 'MEMBER'
			})
			.onConflictDoNothing();
	});
}

export async function leaveChannel(channelId: string, userId: string) {
	const channel = await requireChannelAccess(channelId, userId);
	await db.transaction(async (tx) => {
		await tx
			.delete(channelMembers)
			.where(and(eq(channelMembers.channelId, channelId), eq(channelMembers.userId, userId)));
		await tx
			.delete(conversationMembers)
			.where(
				and(
					eq(conversationMembers.conversationId, channel.conversationId),
					eq(conversationMembers.userId, userId)
				)
			);
	});
	const { removeUserFromConversationRoom } = await import('./socket/registry.ts');
	removeUserFromConversationRoom(channel.conversationId, userId);
}

export async function inviteChannelMember(
	channelId: string,
	actorId: string,
	targetUserId: string
) {
	const channel = await requireChannelAccess(channelId, actorId);
	await requireWorkspaceManager(channel.workspaceId, actorId);
	await requireWorkspaceMember(channel.workspaceId, targetUserId);
	await db.transaction(async (tx) => {
		await tx
			.insert(channelMembers)
			.values({ id: randomUUID(), channelId, userId: targetUserId, addedBy: actorId })
			.onConflictDoNothing();
		await tx
			.insert(conversationMembers)
			.values({
				id: randomUUID(),
				conversationId: channel.conversationId,
				userId: targetUserId,
				role: 'MEMBER'
			})
			.onConflictDoNothing();
	});
}

export async function removeChannelMember(
	channelId: string,
	actorId: string,
	targetUserId: string
) {
	const channel = await requireChannelAccess(channelId, actorId);
	await requireWorkspaceManager(channel.workspaceId, actorId);
	if (actorId === targetUserId) throw new Error('Use leave channel instead.');
	await db.transaction(async (tx) => {
		await tx
			.delete(channelMembers)
			.where(and(eq(channelMembers.channelId, channelId), eq(channelMembers.userId, targetUserId)));
		await tx
			.delete(conversationMembers)
			.where(
				and(
					eq(conversationMembers.conversationId, channel.conversationId),
					eq(conversationMembers.userId, targetUserId)
				)
			);
	});
	const { removeUserFromConversationRoom } = await import('./socket/registry.ts');
	removeUserFromConversationRoom(channel.conversationId, targetUserId);
}

export async function listWorkspaces(userId: string) {
	return db
		.select({ workspace: workspaces, member: workspaceMembers })
		.from(workspaceMembers)
		.innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
		.where(eq(workspaceMembers.userId, userId))
		.orderBy(workspaces.name);
}

export async function discoverWorkspaces(userId: string) {
	const memberships = await db
		.select({ workspaceId: workspaceMembers.workspaceId })
		.from(workspaceMembers)
		.where(eq(workspaceMembers.userId, userId));
	const joinedIds = memberships.map((row) => row.workspaceId);
	const all = await db.query.workspaces.findMany({ orderBy: workspaces.name });
	return all.filter((workspace) => !joinedIds.includes(workspace.id));
}

export async function updateChannel(
	workspaceId: string,
	channelId: string,
	actorId: string,
	input: { name?: string; description?: string; type?: 'PUBLIC' | 'PRIVATE'; position?: number }
) {
	await requireWorkspaceManager(workspaceId, actorId);
	const parsed = z
		.object({
			name: z
				.string()
				.trim()
				.min(2)
				.max(80)
				.regex(/^[a-z0-9][a-z0-9-]*$/)
				.optional(),
			description: z.string().trim().max(500).optional(),
			type: z.enum(['PUBLIC', 'PRIVATE']).optional(),
			position: z.number().int().min(0).max(1000).optional()
		})
		.parse(input);
	const channel = await db.query.channels.findFirst({ where: eq(channels.id, channelId) });
	if (!channel || channel.workspaceId !== workspaceId) throw new Error('Channel not found.');
	await db.update(channels).set(parsed).where(eq(channels.id, channelId));
	if (parsed.name) {
		await db
			.update(conversations)
			.set({ name: parsed.name, description: parsed.description ?? channel.description })
			.where(eq(conversations.id, channel.conversationId));
	}
	return db.query.channels.findFirst({ where: eq(channels.id, channelId) });
}

export async function deleteChannel(workspaceId: string, channelId: string, actorId: string) {
	await requireWorkspaceManager(workspaceId, actorId);
	const channel = await db.query.channels.findFirst({ where: eq(channels.id, channelId) });
	if (!channel || channel.workspaceId !== workspaceId) throw new Error('Channel not found.');
	if (channel.name === 'general') throw new Error('The general channel cannot be deleted.');
	await db.transaction(async (tx) => {
		await tx.delete(channels).where(eq(channels.id, channelId));
		await tx.delete(conversations).where(eq(conversations.id, channel.conversationId));
	});
}

export async function deleteWorkspace(workspaceId: string, actorId: string) {
	const member = await requireWorkspaceMember(workspaceId, actorId);
	if (member.role !== 'OWNER') throw new Error('Only the owner can delete a workspace.');
	await db.transaction(async (tx) => {
		const workspaceChannels = await tx
			.select({ conversationId: channels.conversationId })
			.from(channels)
			.where(eq(channels.workspaceId, workspaceId));
		await tx.delete(channels).where(eq(channels.workspaceId, workspaceId));
		if (workspaceChannels.length > 0) {
			await tx.delete(conversations).where(
				inArray(
					conversations.id,
					workspaceChannels.map((row) => row.conversationId)
				)
			);
		}
		await tx.delete(workspaces).where(eq(workspaces.id, workspaceId));
	});
}

export async function transferWorkspaceOwnership(
	workspaceId: string,
	actorId: string,
	targetUserId: string
) {
	const owner = await requireWorkspaceMember(workspaceId, actorId);
	if (owner.role !== 'OWNER') throw new Error('Only the owner can transfer ownership.');
	await requireWorkspaceMember(workspaceId, targetUserId);
	await db.transaction(async (tx) => {
		await tx
			.update(workspaceMembers)
			.set({ role: 'MEMBER' })
			.where(
				and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, actorId))
			);
		await tx
			.update(workspaceMembers)
			.set({ role: 'OWNER' })
			.where(
				and(
					eq(workspaceMembers.workspaceId, workspaceId),
					eq(workspaceMembers.userId, targetUserId)
				)
			);
		await tx
			.update(workspaces)
			.set({ ownerId: targetUserId })
			.where(eq(workspaces.id, workspaceId));
	});
}

export async function removeWorkspaceMember(
	workspaceId: string,
	actorId: string,
	targetUserId: string
) {
	const actor = await requireWorkspaceManager(workspaceId, actorId);
	const target = await requireWorkspaceMember(workspaceId, targetUserId);
	if (target.role === 'OWNER') throw new Error('The owner cannot be removed.');
	if (actor.role === 'ADMIN' && target.role === 'ADMIN') {
		throw new Error('Administrators cannot remove other administrators.');
	}
	await db
		.delete(workspaceMembers)
		.where(
			and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, targetUserId))
		);
}
