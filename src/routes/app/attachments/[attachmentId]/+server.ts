import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireAttachmentAccess } from '#lib/server/attachments.ts';
import { getObjectStorage } from '#lib/server/storage.ts';

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const { attachment } = await requireAttachmentAccess(params.attachmentId, locals.user.id);
	const storage = getObjectStorage();
	if (storage.getDownloadUrl) {
		const url = await storage.getDownloadUrl(attachment.storageKey, attachment.originalFileName);
		redirect(302, url);
	}
	const data = await storage.get(attachment.storageKey);
	return new Response(new Uint8Array(data).buffer, {
		headers: {
			'Content-Type': attachment.mimeType,
			'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalFileName)}`,
			'Cache-Control': 'private, no-store'
		}
	});
};
