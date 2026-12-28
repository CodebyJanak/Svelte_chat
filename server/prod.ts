/* eslint-disable @typescript-eslint/no-floating-promises */
import http from 'node:http';
import { initializeSocketServer } from '../src/lib/server/socket/server.ts';

const buildHandlerPath = '../build/handler.js';
const { handler } = (await import(buildHandlerPath)) as {
	handler: (
		request: http.IncomingMessage,
		response: http.ServerResponse,
		next: () => void
	) => void | Promise<void>;
};

const port = Number(process.env.PORT ?? 3000);
const origin = process.env.ORIGIN;
if (!origin) throw new Error('ORIGIN must be set in production.');

const httpServer = http.createServer((request, response) => {
	void handler(request, response, () => {
		response.statusCode = 404;
		response.end();
	});
});

const allowedOrigins = (process.env.SOCKET_ALLOWED_ORIGINS ?? origin)
	.split(',')
	.map((value) => value.trim())
	.filter(Boolean);

const io = initializeSocketServer(httpServer, {
	serverOrigin: `http://127.0.0.1:${port}`,
	allowedOrigins
});

httpServer.listen(port, '0.0.0.0', () => {
	console.log(`Connectly listening on port ${port}`);
});

const shutdown = (signal: string) => {
	console.log(`Received ${signal}; shutting down.`);
	io.close();
	httpServer.close(() => process.exit(0));
	setTimeout(() => process.exit(1), 10_000).unref();
};

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
