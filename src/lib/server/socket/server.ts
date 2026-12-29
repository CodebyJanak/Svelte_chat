/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unnecessary-type-assertion */
import type { IncomingHttpHeaders } from 'node:http';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { z } from 'zod';
import { and, eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
	conversationMembers,
	conversations,
	channels,
	messages,
	userBlocks,
	userPresence,
	userProfiles
} from '../db/schema.ts';
import { listConversations, requireConversationMember } from '../conversations.ts';
import {
	addReaction,
	deleteMessage,
	editMessage,
	getMessagesAfter,
	markConversationRead,
	removeReaction,
	sendMessage
} from '../messages.ts';
import { InMemoryPresenceStore, type PresenceStatus } from './presence.ts';
import { removeSocketServer, setSocketServer } from './registry.ts';
import { requireChannelAccess } from '../workspaces.ts';

const roomFor = (conversationId: string) => `conversation:${conversationId}`;

const joinSchema = z.object({ conversationId: z.string().uuid().or(z.string().min(1).max(128)) });
const sendSchema = z.object({
	conversationId: z.string().min(1).max(128),
	content: z.string().trim().min(1).max(4000),
	replyToMessageId: z.string().min(1).max(128).optional(),
	tempId: z.string().min(1).max(128).optional()
});
const messageSchema = z.object({
	messageId: z.string().min(1).max(128)
});
const editSchema = z.object({
	messageId: z.string().min(1).max(128),
	content: z.string().trim().min(1).max(4000)
});
const reactionSchema = z.object({
	messageId: z.string().min(1).max(128),
	emoji: z.string().trim().min(1).max(32)
});
const readSchema = z.object({ conversationId: z.string().min(1).max(128) });
const typingSchema = z.object({ conversationId: z.string().min(1).max(128) });
const syncSchema = z.object({
	conversationId: z.string().min(1).max(128),
	cursor: z
		.object({
			createdAt: z.string().datetime(),
			id: z.string().min(1).max(128)
		})
		.nullable()
		.optional()
});

type SocketUser = { id: string; name?: string };

export type SocketServerOptions = {
	allowedOrigins: string[];
	authOrigin: string;
};

function cookieHeaders(headers: IncomingHttpHeaders): Headers {
	const result = new Headers();
	for (const [key, value] of Object.entries(headers)) {
		if (typeof value === 'string') result.set(key, value);
		else if (Array.isArray(value)) result.set(key, value.join(','));
	}
	return result;
}

async function authenticateSocket(headers: IncomingHttpHeaders, authOrigin: string) {
	const response = await fetch(`${authOrigin}/api/auth/get-session`, {
		headers: cookieHeaders(headers),
		cache: 'no-store'
	});
	if (!response.ok) return null;
	const payload = (await response.json()) as { user?: SocketUser; session?: unknown } | null;
	if (!payload?.user?.id) return null;
	return payload.user;
}

async function conversationIsAllowed(conversationId: string, userId: string) {
	await requireConversationMember(conversationId, userId);
	const conversation = await db.query.conversations.findFirst({
		where: eq(conversations.id, conversationId)
	});
	if (!conversation) throw new Error('Conversation not found.');
	if (conversation.type === 'CHANNEL') {
		const channel = await db.query.channels.findFirst({
			where: eq(channels.conversationId, conversationId)
		});
		if (!channel) throw new Error('Channel not found.');
		await requireChannelAccess(channel.id, userId);
		return;
	}
	if (conversation.type !== 'DIRECT') return;
	const members = await db
		.select({ userId: conversationMembers.userId })
		.from(conversationMembers)
		.where(eq(conversationMembers.conversationId, conversationId));
	for (const member of members) {
		if (member.userId === userId) continue;
		const blocked = await db.query.userBlocks.findFirst({
			where: or(
				and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedId, member.userId)),
				and(eq(userBlocks.blockerId, member.userId), eq(userBlocks.blockedId, userId))
			)
		});
		if (blocked) throw new Error('Conversation is not allowed.');
	}
}

export function initializeSocketServer(httpServer: HttpServer, options: SocketServerOptions) {
	const io = new Server(httpServer, {
		cors: {
			origin: (origin, callback) => {
				if (!origin || options.allowedOrigins.includes(origin)) callback(null, true);
				else callback(new Error('Origin is not allowed.'));
			},
			credentials: true
		},
		pingInterval: 25_000,
		pingTimeout: 20_000
	});
	setSocketServer(io);
	const presence = new InMemoryPresenceStore(async (userId, status) => {
		await db
			.update(userPresence)
			.set({
				actualStatus: status,
				lastSeenAt: status === 'offline' ? new Date() : undefined,
				updatedAt: new Date()
			})
			.where(eq(userPresence.userId, userId));
	});
	const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

	io.use((socket, next) => {
		void authenticateSocket(socket.handshake.headers, options.authOrigin)
			.then((user) => {
				if (!user) return next(new Error('Authentication required.'));
				socket.data.user = user;
				next();
			})
			.catch(() => next(new Error('Authentication failed.')));
	});

	io.on('connection', (socket) => {
		const user = socket.data.user;
		void (async () => {
			const profile = await db.query.userProfiles.findFirst({
				where: eq(userProfiles.userId, user.id)
			});
			const preference = (profile?.statusPreference ?? 'offline') as PresenceStatus;
			const status = presence.connect(user.id, socket.id, preference);
			const conversationsList = await listConversations(user.id, 50, 0);
			for (const conversation of conversationsList) {
				await socket.join(roomFor(conversation.id));
				socket.to(roomFor(conversation.id)).emit('presence:update', { userId: user.id, status });
			}
			socket.emit('presence:update', { userId: user.id, status });
		})();

		const eventWindows = new Map<string, { startedAt: number; count: number }>();
		const checkRateLimit = (event: string) => {
			const now = Date.now();
			const window = eventWindows.get(event);
			if (!window || now - window.startedAt >= 10_000) {
				eventWindows.set(event, { startedAt: now, count: 1 });
				return true;
			}
			if (window.count >= 30) return false;
			window.count++;
			return true;
		};

		socket.on('conversation:join', async (input, ack) => {
			try {
				if (!checkRateLimit('conversation:join')) throw new Error('Too many requests.');
				const payload = joinSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				await socket.join(roomFor(payload.conversationId));
				ack?.({ ok: true });
			} catch (error) {
				ack?.({ ok: false, message: error instanceof Error ? error.message : 'Unable to join.' });
			}
		});

		socket.on('conversation:leave', async (input, ack) => {
			try {
				const payload = joinSchema.parse(input);
				await socket.leave(roomFor(payload.conversationId));
				ack?.({ ok: true });
			} catch {
				ack?.({ ok: false, message: 'Unable to leave.' });
			}
		});

		socket.on('message:send', async (input, ack) => {
			try {
				if (!checkRateLimit('message:send')) throw new Error('Too many requests.');
				const payload = sendSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				const message = await sendMessage(payload.conversationId, user.id, {
					content: payload.content,
					replyToMessageId: payload.replyToMessageId
				});
				const sender = await db.query.userProfiles.findFirst({
					where: eq(userProfiles.userId, user.id)
				});
				const realtime = {
					...message,
					sender: {
						id: user.id,
						displayName: sender?.displayName ?? user.name ?? 'User',
						username: sender?.username ?? 'user',
						avatarUrl: sender?.avatarUrl ?? null
					},
					reactions: [],
					replyPreview: null
				};
				io.to(roomFor(payload.conversationId)).emit('message:new', realtime);
				ack?.({ ok: true, message: realtime, tempId: payload.tempId });
			} catch (error) {
				ack?.({
					ok: false,
					message: error instanceof Error ? error.message : 'Unable to send message.',
					tempId: sendSchema.safeParse(input).success ? sendSchema.parse(input).tempId : undefined
				});
			}
		});

		socket.on('message:edit', async (input, ack) => {
			try {
				const payload = editSchema.parse(input);
				const updated = await editMessage(payload.messageId, user.id, { content: payload.content });
				io.to(roomFor(updated.conversationId)).emit('message:edited', updated);
				ack?.({ ok: true, message: updated });
			} catch (error) {
				ack?.({ ok: false, message: error instanceof Error ? error.message : 'Unable to edit.' });
			}
		});

		socket.on('message:delete', async (input, ack) => {
			try {
				const payload = messageSchema.parse(input);
				const deleted = await deleteMessage(payload.messageId, user.id);
				io.to(roomFor(deleted.conversationId)).emit('message:deleted', deleted);
				ack?.({ ok: true, message: deleted });
			} catch (error) {
				ack?.({ ok: false, message: error instanceof Error ? error.message : 'Unable to delete.' });
			}
		});

		socket.on('reaction:add', async (input, ack) => {
			try {
				const payload = reactionSchema.parse(input);
				await addReaction(payload.messageId, user.id, { emoji: payload.emoji });
				const message = await db.query.messages.findFirst({
					where: eq(messages.id, payload.messageId)
				});
				if (message) {
					io.to(roomFor(message.conversationId)).emit('reaction:added', {
						messageId: payload.messageId,
						conversationId: message.conversationId,
						emoji: payload.emoji,
						userId: user.id
					});
				}
				ack?.({ ok: true });
			} catch (error) {
				ack?.({ ok: false, message: error instanceof Error ? error.message : 'Unable to react.' });
			}
		});

		socket.on('reaction:remove', async (input, ack) => {
			try {
				const payload = reactionSchema.parse(input);
				await removeReaction(payload.messageId, user.id, payload.emoji);
				const message = await db.query.messages.findFirst({
					where: eq(messages.id, payload.messageId)
				});
				if (message) {
					io.to(roomFor(message.conversationId)).emit('reaction:removed', {
						messageId: payload.messageId,
						conversationId: message.conversationId,
						emoji: payload.emoji,
						userId: user.id
					});
				}
				ack?.({ ok: true });
			} catch (error) {
				ack?.({ ok: false, message: error instanceof Error ? error.message : 'Unable to react.' });
			}
		});

		socket.on('read:mark', async (input, ack) => {
			try {
				const payload = readSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				await markConversationRead(payload.conversationId, user.id);
				io.to(roomFor(payload.conversationId)).emit('read:updated', {
					conversationId: payload.conversationId,
					userId: user.id,
					readAt: new Date().toISOString()
				});
				ack?.({ ok: true });
			} catch (error) {
				ack?.({
					ok: false,
					message: error instanceof Error ? error.message : 'Unable to update read state.'
				});
			}
		});

		socket.on('typing:start', async (input) => {
			try {
				const payload = typingSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				socket.to(roomFor(payload.conversationId)).emit('typing:start', {
					conversationId: payload.conversationId,
					userId: user.id
				});
				const key = `${payload.conversationId}:${user.id}`;
				const existing = typingTimers.get(key);
				if (existing) clearTimeout(existing);
				typingTimers.set(
					key,
					setTimeout(() => {
						io.to(roomFor(payload.conversationId)).emit('typing:stop', {
							conversationId: payload.conversationId,
							userId: user.id
						});
						typingTimers.delete(key);
					}, 3_000)
				);
			} catch {
				socket.emit('socket:error', { message: 'Unable to publish typing state.' });
			}
		});

		socket.on('typing:stop', async (input) => {
			try {
				const payload = typingSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				const key = `${payload.conversationId}:${user.id}`;
				const timer = typingTimers.get(key);
				if (timer) clearTimeout(timer);
				typingTimers.delete(key);
				socket.to(roomFor(payload.conversationId)).emit('typing:stop', {
					conversationId: payload.conversationId,
					userId: user.id
				});
			} catch {
				socket.emit('socket:error', { message: 'Unable to publish typing state.' });
			}
		});

		socket.on('sync:messages', async (input, ack) => {
			try {
				const payload = syncSchema.parse(input);
				await conversationIsAllowed(payload.conversationId, user.id);
				if (!payload.cursor) {
					ack?.({ ok: true, items: [] });
					return;
				}
				const items = await getMessagesAfter(
					payload.conversationId,
					user.id,
					new Date(payload.cursor.createdAt),
					payload.cursor.id
				);
				ack?.({ ok: true, items });
			} catch (error) {
				ack?.({
					ok: false,
					message: error instanceof Error ? error.message : 'Unable to synchronize.'
				});
			}
		});

		socket.on('disconnect', () => {
			const status = presence.disconnect(user.id, socket.id);
			if (status) {
				for (const room of socket.rooms) {
					if (room.startsWith('conversation:')) {
						socket.to(room).emit('presence:update', { userId: user.id, status });
					}
				}
			}
		});
	});

	io.on('close', () => {
		removeSocketServer();
	});

	return io;
}
