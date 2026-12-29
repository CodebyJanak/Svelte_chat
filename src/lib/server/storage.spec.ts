import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllEnvs();
	vi.resetModules();
});

describe('attachment storage configuration', () => {
	it('disables attachments in production unless explicit storage is available', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('STORAGE_PROVIDER', 'disabled');
		const { getObjectStorage, isAttachmentStorageEnabled } = await import('./storage');
		expect(getObjectStorage()).toBeNull();
		expect(isAttachmentStorageEnabled()).toBe(false);
	});

	it('allows the local provider for development only', async () => {
		vi.stubEnv('NODE_ENV', 'development');
		vi.stubEnv('STORAGE_PROVIDER', 'local');
		const { getObjectStorage } = await import('./storage');
		expect(getObjectStorage()).not.toBeNull();

		vi.stubEnv('NODE_ENV', 'production');
		vi.resetModules();
		const production = await import('./storage');
		expect(production.getObjectStorage()).toBeNull();
	});

	it('does not crash when S3 is selected without a bucket', async () => {
		vi.stubEnv('NODE_ENV', 'production');
		vi.stubEnv('STORAGE_PROVIDER', 's3');
		vi.stubEnv('S3_BUCKET', '');
		const { getObjectStorage, isAttachmentStorageEnabled } = await import('./storage');
		expect(getObjectStorage()).toBeNull();
		expect(isAttachmentStorageEnabled()).toBe(false);
	});
});
