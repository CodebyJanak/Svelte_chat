import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { createWorkspace } from '#lib/server/workspaces.ts';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	return {};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const name = form.get('name');
		const description = form.get('description');
		try {
			const workspace = await createWorkspace(locals.user.id, {
				name: typeof name === 'string' ? name : '',
				description: typeof description === 'string' ? description : ''
			});
			redirect(303, `/app/workspaces/${workspace.id}`);
		} catch (error) {
			if (error && typeof error === 'object' && 'status' in error) throw error;
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to create workspace.'
			});
		}
	}
};
