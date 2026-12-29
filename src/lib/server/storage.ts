import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
	DeleteObjectCommand,
	GetObjectCommand,
	PutObjectCommand,
	S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface ObjectStorage {
	put(key: string, data: Uint8Array, mimeType: string): Promise<void>;
	get(key: string): Promise<Uint8Array>;
	delete(key: string): Promise<void>;
	getDownloadUrl?(key: string, fileName: string): Promise<string>;
}

class LocalObjectStorage implements ObjectStorage {
	constructor(private readonly root: string) {}

	private pathFor(key: string) {
		const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
		if (normalized.includes('..')) throw new Error('Invalid storage key.');
		return join(this.root, ...normalized.split('/'));
	}

	async put(key: string, data: Uint8Array, mimeType: string) {
		const path = this.pathFor(key);
		await mkdir(join(path, '..'), { recursive: true });
		await writeFile(path, data);
		void mimeType;
	}

	async get(key: string) {
		return readFile(this.pathFor(key));
	}

	async delete(key: string) {
		await unlink(this.pathFor(key)).catch(() => undefined);
	}
}

class S3ObjectStorage implements ObjectStorage {
	private readonly client: S3Client;

	constructor(
		private readonly bucket: string,
		private readonly endpoint?: string,
		private readonly region = 'auto'
	) {
		this.client = new S3Client({
			region,
			endpoint,
			forcePathStyle: true,
			credentials:
				process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
					? {
							accessKeyId: process.env.S3_ACCESS_KEY_ID,
							secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
						}
					: undefined
		});
	}

	async put(key: string, data: Uint8Array, mimeType: string) {
		await this.client.send(
			new PutObjectCommand({
				Bucket: this.bucket,
				Key: key,
				Body: data,
				ContentType: mimeType
			})
		);
	}

	async get(key: string) {
		const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
		if (!result.Body) throw new Error('Stored object is missing.');
		return new Uint8Array(await result.Body.transformToByteArray());
	}

	async delete(key: string) {
		await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
	}

	async getDownloadUrl(key: string, fileName: string) {
		const command = new GetObjectCommand({
			Bucket: this.bucket,
			Key: key,
			ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`
		});
		return getSignedUrl(this.client, command, { expiresIn: 300 });
	}
}

let storage: ObjectStorage | null = null;

export const ATTACHMENTS_DISABLED_MESSAGE = 'File attachments are disabled on this deployment.';

export function isAttachmentStorageEnabled(): boolean {
	return getObjectStorage() !== null;
}

export function getObjectStorage(): ObjectStorage | null {
	if (storage) return storage;
	const provider = process.env.STORAGE_PROVIDER?.trim().toLowerCase();
	if (provider === 's3') {
		const bucket = process.env.S3_BUCKET;
		if (!bucket) return null;
		storage = new S3ObjectStorage(bucket, process.env.S3_ENDPOINT, process.env.S3_REGION ?? 'auto');
		return storage;
	}
	if (provider === 'local' && process.env.NODE_ENV !== 'production') {
		storage = new LocalObjectStorage(
			process.env.LOCAL_STORAGE_DIR ?? join(process.cwd(), 'data', 'uploads')
		);
		return storage;
	}
	return null;
}
