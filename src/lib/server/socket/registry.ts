import type { Server } from 'socket.io';

let io: Server | null = null;

export function setSocketServer(server: Server) {
	io = server;
}

export function removeSocketServer() {
	io = null;
}

export function removeUserFromConversationRoom(conversationId: string, userId: string) {
	if (!io) return;
	for (const socket of io.sockets.sockets.values()) {
		const data = socket.data as { user?: { id: string } };
		if (data.user?.id === userId) {
			void socket.leave(`conversation:${conversationId}`);
		}
	}
}

export function broadcastToConversation(conversationId: string, event: string, payload: unknown) {
	io?.to(`conversation:${conversationId}`).emit(event, payload);
}
