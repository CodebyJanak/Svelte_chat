import http from 'node:http';
import { createServer as createViteServer } from 'vite';

try {
	process.loadEnvFile('.env');
} catch {
	// Environment variables may be supplied by the process instead.
}

const { initializeSocketServer } = await import('../src/lib/server/socket/server.ts');

const port = Number(process.env.PORT ?? 5173);
const origin = process.env.ORIGIN ?? `http://localhost:${port}`;
const vite = await createViteServer({
	server: { middlewareMode: true },
	appType: 'custom'
});

const httpServer = http.createServer((request, response) => {
	vite.middlewares(request, response);
});

initializeSocketServer(httpServer, {
	serverOrigin: `http://127.0.0.1:${port}`,
	allowedOrigins: [origin]
});

httpServer.listen(port, '0.0.0.0', () => {
	console.log(`Connectly listening at ${origin}`);
});

const shutdown = async (signal: string) => {
	console.log(`Received ${signal}; shutting down.`);
	httpServer.close();
	await vite.close();
	process.exit(0);
};

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
