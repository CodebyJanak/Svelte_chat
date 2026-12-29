/* eslint-disable @typescript-eslint/no-floating-promises */
import http from 'node:http';

try {
	process.loadEnvFile('.env');
} catch {
	// Hosted environments normally inject variables into process.env.
}

async function start() {
	const { initializeSocketServer } = await import('../src/lib/server/socket/server.ts');
	const port = Number(process.env.PORT ?? 3000);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		throw new Error('PORT must be a valid TCP port.');
	}

	const origin = process.env.ORIGIN;
	if (!origin) throw new Error('ORIGIN must be set in production.');
	let originUrl: URL;
	try {
		originUrl = new URL(origin);
	} catch {
		throw new Error('ORIGIN must be a valid absolute URL.');
	}
	if (originUrl.protocol !== 'https:' && originUrl.hostname !== 'localhost') {
		throw new Error('ORIGIN must use HTTPS outside local development.');
	}

	const buildHandlerPath = '../build/handler.js';
	const { handler } = (await import(buildHandlerPath)) as {
		handler: (
			request: http.IncomingMessage,
			response: http.ServerResponse,
			next: () => void
		) => void | Promise<void>;
	};

	const httpServer = http.createServer((request, response) => {
		void handler(request, response, () => {
			response.statusCode = 404;
			response.end();
		});
	});

	const allowedOrigins = (
		process.env.ALLOWED_APP_ORIGINS ??
		process.env.SOCKET_ALLOWED_ORIGINS ??
		origin
	)
		.split(',')
		.map((value) => value.trim())
		.filter(Boolean);

	const io = initializeSocketServer(httpServer, {
		authOrigin: origin,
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
}

void start().catch((error) => {
	console.error(
		'Connectly production server failed to start:',
		error instanceof Error ? error.message : 'Unknown startup error'
	);
	process.exit(1);
});
