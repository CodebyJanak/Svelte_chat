import type { RequestHandler } from './$types';
import { checkDatabaseConnection } from '#lib/server/db/index.ts';

export const GET: RequestHandler = async () => {
	try {
		await checkDatabaseConnection();
		return Response.json(
			{ status: 'ok' },
			{
				status: 200,
				headers: { 'Cache-Control': 'no-store' }
			}
		);
	} catch {
		return Response.json(
			{ status: 'unavailable' },
			{
				status: 503,
				headers: { 'Cache-Control': 'no-store' }
			}
		);
	}
};
