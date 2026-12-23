import { describe, expect, it } from 'vitest';
import { generatePublicId, normalizeUsername, usernameSchema } from './identity';

describe('username identity', () => {
	it('normalizes names into valid usernames', () => {
		expect(normalizeUsername('Alex Morgan')).toBe('alex_morgan');
		expect(normalizeUsername('  Jane  Doe! ')).toBe('jane_doe');
	});

	it('accepts and normalizes valid usernames', () => {
		expect(usernameSchema.parse('Alex_Morgan')).toBe('alex_morgan');
	});

	it('rejects invalid, short, and reserved usernames', () => {
		expect(() => usernameSchema.parse('ab')).toThrow();
		expect(() => usernameSchema.parse('bad-name')).toThrow();
		expect(() => usernameSchema.parse('admin')).toThrow();
	});

	it('generates collision-resistant public IDs in the documented format', () => {
		const ids = new Set(Array.from({ length: 100 }, () => generatePublicId()));
		expect(ids.size).toBe(100);
		for (const id of ids) expect(id).toMatch(/^CNX-[A-Z2-9]{7}$/);
	});
});
