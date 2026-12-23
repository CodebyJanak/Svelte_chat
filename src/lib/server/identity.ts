import { randomBytes } from 'node:crypto';
import { z } from 'zod';

export const RESERVED_USERNAMES = new Set([
	'admin',
	'administrator',
	'connectly',
	'help',
	'moderator',
	'support',
	'system',
	'root'
]);

export const usernameSchema = z
	.string()
	.trim()
	.min(3)
	.max(30)
	.regex(/^[a-zA-Z0-9_]+$/, 'Use only letters, numbers, and underscores.')
	.transform((value) => value.toLowerCase())
	.refine((value) => !RESERVED_USERNAMES.has(value), 'This username is reserved.');

export function generatePublicId(): string {
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const bytes = randomBytes(7);
	let suffix = '';
	for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
	return `CNX-${suffix}`;
}

export function normalizeUsername(name: string): string {
	return name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_+|_+$/g, '')
		.slice(0, 24);
}
