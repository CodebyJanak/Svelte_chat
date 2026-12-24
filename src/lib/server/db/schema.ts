export * from './auth.schema';
import { index, pgEnum, pgTable, text, timestamp, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { user } from './auth.schema';

export const presenceStatus = pgEnum('presence_status', [
	'online',
	'offline',
	'away',
	'do_not_disturb'
]);

export const contactRequestStatus = pgEnum('contact_request_status', [
	'pending',
	'accepted',
	'rejected',
	'cancelled'
]);

export const conversationType = pgEnum('conversation_type', ['DIRECT', 'GROUP']);
export const conversationMemberRole = pgEnum('conversation_member_role', [
	'OWNER',
	'ADMIN',
	'MEMBER'
]);
export const messageType = pgEnum('message_type', ['TEXT', 'SYSTEM']);

export const userProfiles = pgTable(
	'user_profiles',
	{
		userId: text('user_id')
			.primaryKey()
			.references(() => user.id, { onDelete: 'cascade' }),
		username: text('username').notNull().unique(),
		publicId: text('public_id').notNull().unique(),
		displayName: text('display_name').notNull(),
		bio: text('bio').notNull().default(''),
		avatarUrl: text('avatar_url'),
		statusPreference: presenceStatus('status_preference').notNull().default('offline'),
		discoveryEnabled: boolean('discovery_enabled').notNull().default(true),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at')
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		uniqueIndex('user_profiles_username_lower_idx').on(sql`lower(${table.username})`),
		index('user_profiles_public_id_idx').on(table.publicId),
		index('user_profiles_display_name_idx').on(table.displayName)
	]
);

export const contactRequests = pgTable(
	'contact_requests',
	{
		id: text('id').primaryKey(),
		requesterId: text('requester_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		addresseeId: text('addressee_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		status: contactRequestStatus('status').notNull().default('pending'),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at')
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		index('contact_requests_addressee_status_idx').on(table.addresseeId, table.status),
		index('contact_requests_requester_status_idx').on(table.requesterId, table.status)
	]
);

export const userContacts = pgTable(
	'user_contacts',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		contactUserId: text('contact_user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at').defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('user_contacts_pair_idx').on(table.userId, table.contactUserId),
		index('user_contacts_contact_idx').on(table.contactUserId)
	]
);

export const userBlocks = pgTable(
	'user_blocks',
	{
		id: text('id').primaryKey(),
		blockerId: text('blocker_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		blockedId: text('blocked_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		createdAt: timestamp('created_at').defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('user_blocks_pair_idx').on(table.blockerId, table.blockedId),
		index('user_blocks_blocked_idx').on(table.blockedId)
	]
);

export const userPresence = pgTable('user_presence', {
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	actualStatus: presenceStatus('actual_status').notNull().default('offline'),
	lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
	updatedAt: timestamp('updated_at')
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull()
});

export const conversations = pgTable(
	'conversations',
	{
		id: text('id').primaryKey(),
		type: conversationType('type').notNull(),
		name: text('name'),
		description: text('description'),
		avatarUrl: text('avatar_url'),
		directKey: text('direct_key'),
		createdBy: text('created_by')
			.notNull()
			.references(() => user.id, { onDelete: 'restrict' }),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at')
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
		lastMessageAt: timestamp('last_message_at')
	},
	(table) => [
		uniqueIndex('conversations_direct_key_unique').on(table.directKey),
		index('conversations_type_updated_idx').on(table.type, table.updatedAt),
		index('conversations_last_message_idx').on(table.lastMessageAt)
	]
);

export const conversationMembers = pgTable(
	'conversation_members',
	{
		id: text('id').primaryKey(),
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: conversationMemberRole('role').notNull().default('MEMBER'),
		joinedAt: timestamp('joined_at').defaultNow().notNull(),
		lastReadAt: timestamp('last_read_at'),
		mutedAt: timestamp('muted_at'),
		archivedAt: timestamp('archived_at')
	},
	(table) => [
		uniqueIndex('conversation_members_pair_unique').on(table.conversationId, table.userId),
		index('conversation_members_user_idx').on(table.userId),
		index('conversation_members_read_idx').on(table.conversationId, table.lastReadAt)
	]
);

export const messages = pgTable(
	'messages',
	{
		id: text('id').primaryKey(),
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		senderId: text('sender_id')
			.notNull()
			.references(() => user.id, { onDelete: 'restrict' }),
		content: text('content').notNull(),
		messageType: messageType('message_type').notNull().default('TEXT'),
		replyToMessageId: text('reply_to_message_id'),
		editedAt: timestamp('edited_at'),
		deletedAt: timestamp('deleted_at'),
		createdAt: timestamp('created_at').defaultNow().notNull(),
		updatedAt: timestamp('updated_at')
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [
		index('messages_conversation_created_idx').on(table.conversationId, table.createdAt),
		index('messages_reply_idx').on(table.replyToMessageId),
		index('messages_sender_idx').on(table.senderId)
	]
);

export const messageReactions = pgTable(
	'message_reactions',
	{
		id: text('id').primaryKey(),
		messageId: text('message_id')
			.notNull()
			.references(() => messages.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		emoji: text('emoji').notNull(),
		createdAt: timestamp('created_at').defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('message_reactions_unique').on(table.messageId, table.userId, table.emoji),
		index('message_reactions_message_idx').on(table.messageId)
	]
);
