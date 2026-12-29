import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	listNotifications,
	markAllNotificationsRead,
	markNotificationRead
} from '#lib/server/notifications.ts';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return {
		notifications: await listNotifications(
			locals.user.id,
			30,
			url.searchParams.get('cursor') ?? undefined
		)
	};
};

export const actions: Actions = {
	read: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const notificationId = (await request.formData()).get('notificationId');
		if (typeof notificationId !== 'string') return fail(400, { message: 'Invalid notification.' });
		await markNotificationRead(notificationId, locals.user.id);
	},
	readAll: async ({ locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		await markAllNotificationsRead(locals.user.id);
	}
};
