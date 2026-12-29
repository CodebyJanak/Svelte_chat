import { describe, expect, it } from 'vitest';
import {
	decodeCursor,
	editMessageSchema,
	encodeCursor,
	reactionSchema,
	sendMessageSchema
} from './messages';
import { safeOriginalFileName } from './attachments';

describe('messaging validation', () => {
	it('rejects empty and oversized message content', () => {
		expect(() => sendMessageSchema.parse({ content: '   ' })).toThrow();
		expect(() => sendMessageSchema.parse({ content: 'x'.repeat(4001) })).toThrow();
		expect(sendMessageSchema.parse({ content: ' Hello ' }).content).toBe('Hello');
	});

	it('validates edited content and reaction values', () => {
		expect(() => editMessageSchema.parse({ content: '' })).toThrow();
		expect(() => reactionSchema.parse({ emoji: '' })).toThrow();
		expect(() => reactionSchema.parse({ emoji: 'x'.repeat(33) })).toThrow();
		expect(reactionSchema.parse({ emoji: '👍' }).emoji).toBe('👍');
	});

	it('round-trips stable pagination cursors', () => {
		const date = new Date('2026-01-01T12:00:00.000Z');
		const cursor = encodeCursor(date, 'message-123');
		expect(decodeCursor(cursor)).toEqual({ createdAt: date, id: 'message-123' });
		expect(decodeCursor('not-a-cursor')).toBeNull();
	});

	it('sanitizes attachment filenames', () => {
		expect(safeOriginalFileName('../../secret file.pdf')).toBe('secret_file.pdf');
		expect(safeOriginalFileName('')).toBe('attachment');
	});
});
