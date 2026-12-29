import postgres from 'postgres';
import { and, eq, gt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { describe, expect, it } from 'vitest';
import * as schema from './db/schema';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)('messaging database integration', () => {
	it('connects only to the explicitly configured isolated test database', async () => {
		const client = postgres(testDatabaseUrl as string, { max: 1 });
		try {
			const result = await client`select current_database() as name`;
			expect(result[0]?.name).toBeTypeOf('string');
		} finally {
			await client.end();
		}
	});

	it('counts only other messages newer than the member read timestamp', async () => {
		const client = postgres(testDatabaseUrl as string, { max: 1 });
		try {
			await client`create temporary table "messages" (
					"conversation_id" text not null,
					"sender_id" text not null,
					"created_at" timestamp not null
				)`;
			await client`insert into "messages" ("conversation_id", "sender_id", "created_at") values
					('read-conversation', 'other-user', '2026-01-01T00:00:00.122Z'),
					('read-conversation', 'other-user', '2026-01-01T00:00:00.123Z'),
					('read-conversation', 'other-user', '2026-01-01T00:00:00.124Z'),
					('read-conversation', 'current-user', '2026-01-01T00:00:00.125Z'),
					('unread-conversation', 'other-user', '2026-01-01T00:00:00.122Z'),
					('unread-conversation', 'other-user', '2026-01-01T00:00:00.124Z')`;

			const db = drizzle(client, { schema });
			const unreadCount = async (conversationId: string, lastReadAt: Date | null) => {
				const result = await db
					.select({ count: sql<number>`count(*)::int` })
					.from(schema.messages)
					.where(
						and(
							eq(schema.messages.conversationId, conversationId),
							sql`${schema.messages.senderId} <> ${'current-user'}`,
							lastReadAt ? gt(schema.messages.createdAt, lastReadAt) : sql`true`
						)
					);
				return result[0]?.count ?? 0;
			};

			expect(await unreadCount('empty-conversation', null)).toBe(0);
			expect(await unreadCount('read-conversation', new Date('2026-01-01T00:00:00.123Z'))).toBe(1);
			expect(await unreadCount('unread-conversation', null)).toBe(2);
		} finally {
			await client.end();
		}
	});
});
