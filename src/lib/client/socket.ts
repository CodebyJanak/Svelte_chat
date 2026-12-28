import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket() {
	if (!socket) {
		socket = io({
			withCredentials: true,
			reconnection: true,
			reconnectionAttempts: Infinity,
			reconnectionDelay: 500,
			reconnectionDelayMax: 5_000
		});
	}
	return socket;
}

export function disconnectSocket() {
	socket?.removeAllListeners();
	socket?.disconnect();
	socket = null;
}
