export type PresenceStatus = 'online' | 'offline' | 'away' | 'do_not_disturb';

export class InMemoryPresenceStore {
	private connections = new Map<string, Set<string>>();
	private persistStatus: ((userId: string, status: PresenceStatus) => Promise<void>) | null;

	constructor(
		persistStatus: ((userId: string, status: PresenceStatus) => Promise<void>) | null = null
	) {
		this.persistStatus = persistStatus;
	}

	connect(userId: string, socketId: string, preference: PresenceStatus): PresenceStatus {
		let sockets = this.connections.get(userId);
		const firstConnection = !sockets || sockets.size === 0;
		if (!sockets) {
			sockets = new Set();
			this.connections.set(userId, sockets);
		}
		sockets.add(socketId);
		const status = preference === 'offline' ? 'online' : preference;
		if (firstConnection) void this.persist(userId, status);
		return status;
	}

	disconnect(userId: string, socketId: string): PresenceStatus | null {
		const sockets = this.connections.get(userId);
		if (!sockets) return null;
		sockets.delete(socketId);
		if (sockets.size > 0) return null;
		this.connections.delete(userId);
		void this.persist(userId, 'offline');
		return 'offline';
	}

	getStatus(userId: string, preference: PresenceStatus): PresenceStatus {
		if (!this.connections.get(userId)?.size) return 'offline';
		return preference === 'offline' ? 'online' : preference;
	}

	private async persist(userId: string, status: PresenceStatus) {
		await this.persistStatus?.(userId, status);
	}
}
