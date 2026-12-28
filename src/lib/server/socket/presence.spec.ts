import { describe, expect, it } from 'vitest';
import { InMemoryPresenceStore } from './presence.ts';

describe('InMemoryPresenceStore', () => {
	it('keeps a user online while multiple connections remain', () => {
		const presence = new InMemoryPresenceStore();
		expect(presence.connect('user-1', 'socket-1', 'online')).toBe('online');
		expect(presence.connect('user-1', 'socket-2', 'online')).toBe('online');
		expect(presence.disconnect('user-1', 'socket-1')).toBeNull();
		expect(presence.getStatus('user-1', 'online')).toBe('online');
	});

	it('marks a user offline after the final connection disconnects', () => {
		const presence = new InMemoryPresenceStore();
		presence.connect('user-1', 'socket-1', 'offline');
		expect(presence.disconnect('user-1', 'socket-1')).toBe('offline');
		expect(presence.getStatus('user-1', 'offline')).toBe('offline');
	});

	it('uses away and do-not-disturb preferences for active connections', () => {
		const presence = new InMemoryPresenceStore();
		expect(presence.connect('user-1', 'socket-1', 'away')).toBe('away');
		expect(presence.connect('user-2', 'socket-2', 'do_not_disturb')).toBe('do_not_disturb');
	});
});
