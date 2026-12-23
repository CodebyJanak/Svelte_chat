import { fail, redirect } from '@sveltejs/kit';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { userProfiles } from '#lib/server/db/schema.ts';
import { ensureProfile, profileUpdateSchema, updateProfile } from '#lib/server/profiles.ts';
import { eq } from 'drizzle-orm';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const profile = await ensureProfile(locals.user);
	return { profile };
};

export const actions: Actions = {
	update: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const result = profileUpdateSchema.safeParse({
			displayName: form.get('displayName'),
			username: form.get('username'),
			bio: form.get('bio'),
			statusPreference: form.get('statusPreference') ?? 'offline',
			discoveryEnabled: form.get('discoveryEnabled') ?? 'true'
		});
		if (!result.success) {
			return fail(400, {
				message: result.error.issues[0]?.message ?? 'Invalid profile information.'
			});
		}
		try {
			await updateProfile(locals.user.id, result.data);
			return { success: 'Profile updated.' };
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Profile update failed.'
			});
		}
	},
	avatar: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const file = form.get('avatar');
		if (!(file instanceof File)) return fail(400, { message: 'Choose an image file.' });
		if (file.size > 2 * 1024 * 1024)
			return fail(400, { message: 'Avatar must be 2 MB or smaller.' });

		const allowed = new Map([
			['image/jpeg', '.jpg'],
			['image/png', '.png'],
			['image/webp', '.webp']
		]);
		const extension = allowed.get(file.type);
		if (!extension) return fail(400, { message: 'Use JPEG, PNG, or WebP.' });

		const profile = await ensureProfile(locals.user);
		const directory = join(process.cwd(), 'static', 'avatars');
		await mkdir(directory, { recursive: true });
		const filename = `${randomUUID()}${extension}`;
		await writeFile(join(directory, filename), Buffer.from(await file.arrayBuffer()));

		if (profile?.avatarUrl?.startsWith('/avatars/')) {
			await unlink(
				join(
					directory,
					extname(profile.avatarUrl) ? profile.avatarUrl.slice('/avatars/'.length) : ''
				)
			).catch(() => undefined);
		}
		await db
			.update(userProfiles)
			.set({ avatarUrl: `/avatars/${filename}` })
			.where(eq(userProfiles.userId, locals.user.id));
		return { success: 'Avatar updated.' };
	},
	removeAvatar: async ({ locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const profile = await ensureProfile(locals.user);
		if (profile?.avatarUrl?.startsWith('/avatars/')) {
			const filename = profile.avatarUrl.slice('/avatars/'.length);
			await unlink(join(process.cwd(), 'static', 'avatars', filename)).catch(() => undefined);
		}
		await db
			.update(userProfiles)
			.set({ avatarUrl: null })
			.where(eq(userProfiles.userId, locals.user.id));
		return { success: 'Avatar removed.' };
	},
	signOut: async ({ request }) => {
		await auth.api.signOut({ headers: request.headers });
		redirect(303, '/auth/login');
	}
};
