import { randomBytes, randomUUID } from 'node:crypto';
import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
	RESERVED_USERNAMES,
	generatePublicId,
	normalizeUsername,
	usernameSchema
} from './identity.ts';
import { db } from './db/index.ts';
import { user } from './db/auth.schema.ts';
import {
	contactRequests,
	userBlocks,
	userContacts,
	userPresence,
	userProfiles
} from './db/schema.ts';

export const profileUpdateSchema = z.object({
	displayName: z.string().trim().min(1).max(60),
	username: usernameSchema,
	bio: z.string().trim().max(500).default(''),
	statusPreference: z.enum(['online', 'offline', 'away', 'do_not_disturb']).default('offline'),
	discoveryEnabled: z
		.union([z.boolean(), z.enum(['true', 'false'])])
		.transform((value) => (typeof value === 'boolean' ? value : value === 'true'))
		.default(true)
});

export const searchSchema = z.object({
	q: z.string().trim().max(100).default(''),
	page: z.coerce.number().int().min(1).max(100).default(1),
	pageSize: z.coerce.number().int().min(1).max(25).default(12),
	type: z.enum(['all', 'username', 'publicId', 'email']).default('all')
});

export { RESERVED_USERNAMES, generatePublicId, normalizeUsername, usernameSchema };

export async function ensureProfile(userRecord: {
	id: string;
	name: string;
	email: string;
	image?: string | null;
}) {
	const existing = await db.query.userProfiles.findFirst({
		where: eq(userProfiles.userId, userRecord.id)
	});
	if (existing) return existing;

	const base = normalizeUsername(userRecord.name || userRecord.email.split('@')[0]) || 'user';
	let username = base;
	for (let attempt = 0; attempt < 10; attempt++) {
		if (!RESERVED_USERNAMES.has(username)) {
			const used = await db.query.userProfiles.findFirst({
				where: eq(userProfiles.username, username)
			});
			if (!used) break;
		}
		username = `${base.slice(0, 20)}_${randomBytes(2).toString('hex')}`;
	}

	const [profile] = await db
		.insert(userProfiles)
		.values({
			userId: userRecord.id,
			username,
			publicId: await generateUniquePublicId(),
			displayName: userRecord.name,
			bio: '',
			avatarUrl: userRecord.image ?? null
		})
		.onConflictDoNothing()
		.returning();

	await db
		.insert(userPresence)
		.values({ userId: userRecord.id, actualStatus: 'offline' })
		.onConflictDoNothing();

	return (
		profile ?? db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userRecord.id) })
	);
}

async function generateUniquePublicId(): Promise<string> {
	for (let attempt = 0; attempt < 10; attempt++) {
		const candidate = generatePublicId();
		const existing = await db.query.userProfiles.findFirst({
			where: eq(userProfiles.publicId, candidate)
		});
		if (!existing) return candidate;
	}
	throw new Error('Unable to allocate a public user ID.');
}

export async function updateProfile(
	userId: string,
	input: z.infer<typeof profileUpdateSchema>,
	avatarUrl?: string | null
) {
	const parsed = profileUpdateSchema.parse(input);
	const duplicate = await db.query.userProfiles.findFirst({
		where: and(
			eq(sql`lower(${userProfiles.username})`, parsed.username),
			sql`${userProfiles.userId} <> ${userId}`
		)
	});
	if (duplicate) throw new Error('That username is already in use.');

	const values = {
		displayName: parsed.displayName,
		username: parsed.username,
		bio: parsed.bio,
		statusPreference: parsed.statusPreference,
		discoveryEnabled: parsed.discoveryEnabled,
		...(avatarUrl !== undefined ? { avatarUrl } : {})
	};
	const [updated] = await db
		.update(userProfiles)
		.set(values)
		.where(eq(userProfiles.userId, userId))
		.returning();
	if (!updated) throw new Error('Profile not found.');
	await db.update(user).set({ name: parsed.displayName }).where(eq(user.id, userId));
	return updated;
}

function pairIds(a: string, b: string) {
	return a < b ? { userId: a, contactUserId: b } : { userId: b, contactUserId: a };
}

export async function sendContactRequest(requesterId: string, addresseeId: string) {
	if (requesterId === addresseeId) throw new Error('You cannot add yourself.');

	const blocked = await db.query.userBlocks.findFirst({
		where: or(
			and(eq(userBlocks.blockerId, requesterId), eq(userBlocks.blockedId, addresseeId)),
			and(eq(userBlocks.blockerId, addresseeId), eq(userBlocks.blockedId, requesterId))
		)
	});
	if (blocked) throw new Error('This contact request is not allowed.');

	const pair = pairIds(requesterId, addresseeId);
	const contact = await db.query.userContacts.findFirst({
		where: and(
			eq(userContacts.userId, pair.userId),
			eq(userContacts.contactUserId, pair.contactUserId)
		)
	});
	if (contact) throw new Error('You are already contacts.');

	const outgoing = await db.query.contactRequests.findFirst({
		where: and(
			or(
				and(
					eq(contactRequests.requesterId, requesterId),
					eq(contactRequests.addresseeId, addresseeId)
				),
				and(
					eq(contactRequests.requesterId, addresseeId),
					eq(contactRequests.addresseeId, requesterId)
				)
			),
			eq(contactRequests.status, 'pending')
		)
	});
	if (outgoing) throw new Error('A pending contact request already exists.');

	const [request] = await db
		.insert(contactRequests)
		.values({ id: randomUUID(), requesterId, addresseeId, status: 'pending' })
		.returning();
	return request;
}

export async function respondToContactRequest(requestId: string, userId: string, accept: boolean) {
	const request = await db.query.contactRequests.findFirst({
		where: and(eq(contactRequests.id, requestId), eq(contactRequests.addresseeId, userId))
	});
	if (!request || request.status !== 'pending') throw new Error('Request not found.');

	return db.transaction(async (tx) => {
		await tx
			.update(contactRequests)
			.set({ status: accept ? 'accepted' : 'rejected' })
			.where(eq(contactRequests.id, requestId));
		if (accept) {
			const pair = pairIds(request.requesterId, request.addresseeId);
			await tx
				.insert(userContacts)
				.values({
					id: randomUUID(),
					userId: pair.userId,
					contactUserId: pair.contactUserId
				})
				.onConflictDoNothing();
		}
	});
}

export async function cancelContactRequest(requestId: string, userId: string) {
	const request = await db.query.contactRequests.findFirst({
		where: and(eq(contactRequests.id, requestId), eq(contactRequests.requesterId, userId))
	});
	if (!request || request.status !== 'pending') throw new Error('Request not found.');
	await db
		.update(contactRequests)
		.set({ status: 'cancelled' })
		.where(eq(contactRequests.id, requestId));
}

export async function removeContact(userId: string, contactUserId: string) {
	const pair = pairIds(userId, contactUserId);
	await db
		.delete(userContacts)
		.where(
			and(eq(userContacts.userId, pair.userId), eq(userContacts.contactUserId, pair.contactUserId))
		);
}

export async function setBlock(blockerId: string, blockedId: string, blocked: boolean) {
	if (blockerId === blockedId) throw new Error('You cannot block yourself.');
	if (blocked) {
		await db.transaction(async (tx) => {
			await tx
				.insert(userBlocks)
				.values({ id: randomUUID(), blockerId, blockedId })
				.onConflictDoNothing();
			await tx
				.delete(contactRequests)
				.where(
					or(
						and(
							eq(contactRequests.requesterId, blockerId),
							eq(contactRequests.addresseeId, blockedId)
						),
						and(
							eq(contactRequests.requesterId, blockedId),
							eq(contactRequests.addresseeId, blockerId)
						)
					)
				);
			const pair = pairIds(blockerId, blockedId);
			await tx
				.delete(userContacts)
				.where(
					and(
						eq(userContacts.userId, pair.userId),
						eq(userContacts.contactUserId, pair.contactUserId)
					)
				);
		});
		return;
	}
	await db
		.delete(userBlocks)
		.where(and(eq(userBlocks.blockerId, blockerId), eq(userBlocks.blockedId, blockedId)));
}

export async function searchProfiles(
	actorId: string,
	input: z.infer<typeof searchSchema>,
	emailLookup: (email: string) => Promise<string | null>
) {
	const parsed = searchSchema.parse(input);
	if (!parsed.q) return { items: [], page: parsed.page, pageSize: parsed.pageSize, total: 0 };

	let conditions;
	if (parsed.type === 'email') {
		const userId = await emailLookup(parsed.q);
		if (!userId) return { items: [], page: parsed.page, pageSize: parsed.pageSize, total: 0 };
		conditions = eq(userProfiles.userId, userId);
	} else if (parsed.type === 'publicId') {
		conditions = ilike(userProfiles.publicId, parsed.q);
	} else if (parsed.type === 'username') {
		conditions = ilike(userProfiles.username, parsed.q);
	} else {
		conditions = or(
			ilike(userProfiles.username, `%${parsed.q}%`),
			ilike(userProfiles.publicId, `%${parsed.q}%`)
		);
	}

	const base = and(conditions, eq(userProfiles.discoveryEnabled, true));
	const countRows = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(userProfiles)
		.where(base);
	const total = countRows[0]?.count ?? 0;
	const items = await db
		.select({
			userId: userProfiles.userId,
			username: userProfiles.username,
			publicId: userProfiles.publicId,
			displayName: userProfiles.displayName,
			avatarUrl: userProfiles.avatarUrl,
			statusPreference: userProfiles.statusPreference,
			actualStatus: userPresence.actualStatus,
			lastSeenAt: userPresence.lastSeenAt
		})
		.from(userProfiles)
		.leftJoin(userPresence, eq(userPresence.userId, userProfiles.userId))
		.where(base)
		.orderBy(asc(userProfiles.username))
		.limit(parsed.pageSize)
		.offset((parsed.page - 1) * parsed.pageSize);

	return { items, page: parsed.page, pageSize: parsed.pageSize, total };
}
