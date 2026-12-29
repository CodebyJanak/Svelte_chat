import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	getNotificationPreferences,
	updateNotificationPreferences
} from '#lib/server/notifications.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return { preferences: await getNotificationPreferences(locals.user.id) };
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const checkbox = (name: string) => form.get(name) === 'on';
		try {
			await updateNotificationPreferences(locals.user.id, {
				directMessages: checkbox('directMessages'),
				groupMessages: checkbox('groupMessages'),
				channelMessages: checkbox('channelMessages'),
				mentions: checkbox('mentions'),
				replies: checkbox('replies'),
				workspaceInvitations: checkbox('workspaceInvitations')
			});
			return { success: 'Notification preferences updated.' };
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to update preferences.'
			});
		}
	}
};
