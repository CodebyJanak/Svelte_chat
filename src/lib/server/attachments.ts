import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from './db/index.ts';
import {
	channels,
	conversationMembers,
	conversations,
	messages,
	messageAttachments
} from './db/schema.ts';
import { isBlocked, requireConversationMember } from './conversations.ts';
import { requireChannelAccess } from './workspaces.ts';
import {
	ATTACHMENTS_DISABLED_MESSAGE,
	getObjectStorage,
	isAttachmentStorageEnabled
} from './storage.ts';

export const DEFAULT_ATTACHMENT_MAX_BYTES = 25 * 1024 * 1024;

export function getAttachmentMaxBytes() {
	const configured = Number(process.env.ATTACHMENT_MAX_BYTES);
	return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_ATTACHMENT_MAX_BYTES;
}

export function safeOriginalFileName(fileName: string) {
	const baseName = fileName.replace(/^.*[\\/]/, '');
	return (
		baseName
			.normalize('NFKC')
			.replace(/[^\w.-]+/g, '_')
			.replace(/^\.+/, '')
			.replace(/[/\\]/g, '_')
			.slice(0, 255) || 'attachment'
	);
}

const allowedTypes = new Map<string, string[]>([
	['image/jpeg', ['jpg', 'jpeg']],
	['image/png', ['png']],
	['image/webp', ['webp']],
	['image/gif', ['gif']],
	['application/pdf', ['pdf']],
	['text/plain', ['txt']],
	['text/csv', ['csv']],
	['application/zip', ['zip']]
]);

export async function validateAttachment(file: File) {
	const maxBytes = getAttachmentMaxBytes();
	if (!file.size || file.size > maxBytes) {
		throw new Error(
			`File size must be between 1 byte and ${Math.floor(maxBytes / 1024 / 1024)} MB.`
		);
	}
	const name = safeOriginalFileName(file.name).toLowerCase();
	const ext = extname(name).slice(1);
	if (!allowedTypes.get(file.type)?.includes(ext)) {
		throw new Error('File type or extension is not allowed.');
	}
	const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
	if (
		file.type === 'image/jpeg' &&
		!(header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff)
	) {
		throw new Error('The uploaded JPEG file could not be verified.');
	}
	if (
		file.type === 'image/png' &&
		!header.every((value, index) => value === [137, 80, 78, 71, 13, 10, 26, 10][index])
	) {
		throw new Error('The uploaded PNG file could not be verified.');
	}
	if (file.type === 'image/webp' && String.fromCharCode(...header.slice(0, 4)) !== 'RIFF') {
		throw new Error('The uploaded WebP file could not be verified.');
	}
	if (
		file.type === 'image/gif' &&
		!['GIF87a', 'GIF89a'].includes(String.fromCharCode(...header.slice(0, 6)))
	) {
		throw new Error('The uploaded GIF file could not be verified.');
	}
	if (file.type === 'application/pdf' && String.fromCharCode(...header.slice(0, 5)) !== '%PDF-') {
		throw new Error('The uploaded PDF file could not be verified.');
	}
	if (file.type === 'application/zip' && !(header[0] === 0x50 && header[1] === 0x4b)) {
		throw new Error('The uploaded ZIP file could not be verified.');
	}
	return { mimeType: file.type, originalFileName: safeOriginalFileName(file.name), ext };
}

const uploadWindows = new Map<string, { startedAt: number; count: number }>();

export function checkUploadRateLimit(userId: string) {
	const now = Date.now();
	const window = uploadWindows.get(userId);
	if (!window || now - window.startedAt >= 10 * 60 * 1000) {
		uploadWindows.set(userId, { startedAt: now, count: 1 });
		return true;
	}
	if (window.count >= 10) return false;
	window.count++;
	return true;
}

export async function uploadAttachment(
	conversationId: string,
	messageId: string,
	uploaderId: string,
	file: File
) {
	await requireConversationMember(conversationId, uploaderId);
	if (!isAttachmentStorageEnabled()) {
		throw new Error(ATTACHMENTS_DISABLED_MESSAGE);
	}
	const validated = await validateAttachment(file);
	const id = randomUUID();
	const ext = validated.ext ? `.${validated.ext}` : '';
	const storageKey = `attachments/${randomUUID()}/${id}${ext}`;
	await db
		.insert(messageAttachments)
		.values({
			id,
			messageId,
			uploaderId,
			originalFileName: validated.originalFileName,
			storageKey,
			mimeType: validated.mimeType,
			fileSize: file.size,
			status: 'PENDING'
		})
		.returning();
	try {
		await getObjectStorage()!.put(
			storageKey,
			new Uint8Array(await file.arrayBuffer()),
			validated.mimeType
		);
		const [uploaded] = await db
			.update(messageAttachments)
			.set({ status: 'UPLOADED', updatedAt: new Date() })
			.where(eq(messageAttachments.id, id))
			.returning();
		return uploaded;
	} catch (error) {
		await db
			.update(messageAttachments)
			.set({ status: 'FAILED', updatedAt: new Date() })
			.where(eq(messageAttachments.id, id));
		await getObjectStorage()
			?.delete(storageKey)
			.catch(() => undefined);
		throw error;
	}
}

export async function getMessageAttachments(messageIds: string[]) {
	if (messageIds.length === 0) return [];
	return db
		.select()
		.from(messageAttachments)
		.where(
			and(
				inArray(messageAttachments.messageId, messageIds),
				eq(messageAttachments.status, 'UPLOADED')
			)
		);
}

export async function requireAttachmentAccess(attachmentId: string, userId: string) {
	const attachment = await db.query.messageAttachments.findFirst({
		where: eq(messageAttachments.id, attachmentId)
	});
	if (!attachment || attachment.status !== 'UPLOADED') throw new Error('Attachment not found.');
	const message = await db.query.messages.findFirst({
		where: eq(messages.id, attachment.messageId)
	});
	if (!message || message.deletedAt) throw new Error('Attachment not found.');
	await requireConversationMember(message.conversationId, userId);
	const conversation = await db.query.conversations.findFirst({
		where: eq(conversations.id, message.conversationId)
	});
	if (conversation?.type === 'DIRECT') {
		const members = await db
			.select({ userId: conversationMembers.userId })
			.from(conversationMembers)
			.where(eq(conversationMembers.conversationId, message.conversationId));
		for (const member of members) {
			if (member.userId !== userId && (await isBlocked(userId, member.userId))) {
				throw new Error('Attachment not found or access denied.');
			}
		}
	}
	const channel = await db.query.channels.findFirst({
		where: eq(channels.conversationId, message.conversationId)
	});
	if (channel) await requireChannelAccess(channel.id, userId);
	return { attachment, message, conversation };
}

export async function deleteAttachment(attachmentId: string, actorId: string) {
	const { attachment, message } = await requireAttachmentAccess(attachmentId, actorId);
	const member = await requireConversationMember(message.conversationId, actorId);
	if (attachment.uploaderId !== actorId && member.role === 'MEMBER') {
		throw new Error('You can only remove your own attachments.');
	}
	await db
		.update(messageAttachments)
		.set({ status: 'DELETED', updatedAt: new Date() })
		.where(eq(messageAttachments.id, attachmentId));
	await getObjectStorage()?.delete(attachment.storageKey);
}
