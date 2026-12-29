import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { ensureProfile } from '#lib/server/profiles.ts';
import { getUnreadNotificationCount } from '#lib/server/notifications.ts';

export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const profile = await ensureProfile(locals.user);
	const unreadNotifications = await getUnreadNotificationCount(locals.user.id);
	return { user: locals.user, profile, unreadNotifications };
};
