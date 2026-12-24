import postgres from 'postgres';
import { describe, expect, it } from 'vitest';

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
});
