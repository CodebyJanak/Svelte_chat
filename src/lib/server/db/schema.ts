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
