import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { discoverWorkspaces, joinWorkspace, listWorkspaces } from '#lib/server/workspaces.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return {
		workspaces: await listWorkspaces(locals.user.id),
		discoverable: await discoverWorkspaces(locals.user.id)
	};
};

export const actions: Actions = {
	join: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const workspaceId = (await request.formData()).get('workspaceId');
		if (typeof workspaceId !== 'string') return fail(400, { message: 'Invalid workspace.' });
		try {
			await joinWorkspace(workspaceId, locals.user.id);
			return { success: true };
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to join workspace.'
			});
		}
	}
};
