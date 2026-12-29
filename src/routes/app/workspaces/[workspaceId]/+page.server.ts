import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { userProfiles, workspaceMembers, workspaces } from '#lib/server/db/schema.ts';
import {
	createChannel,
	joinPublicChannel,
	listWorkspaceChannels,
	requireWorkspaceMember
} from '#lib/server/workspaces.ts';

export const load: PageServerLoad = async ({ locals, params }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const member = await requireWorkspaceMember(params.workspaceId, locals.user.id);
	const workspace = await db.query.workspaces.findFirst({
		where: eq(workspaces.id, params.workspaceId)
	});
	if (!workspace) redirect(302, '/app/workspaces');
	const channels = await listWorkspaceChannels(params.workspaceId, locals.user.id);
	const members = await db
		.select({ member: workspaceMembers, profile: userProfiles })
		.from(workspaceMembers)
		.innerJoin(userProfiles, eq(userProfiles.userId, workspaceMembers.userId))
		.where(eq(workspaceMembers.workspaceId, params.workspaceId));
	return { workspace, member, channels, members };
};

export const actions: Actions = {
	joinChannel: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const channelId = (await request.formData()).get('channelId');
		if (typeof channelId !== 'string') return fail(400, { message: 'Invalid channel.' });
		try {
			await joinPublicChannel(channelId, locals.user.id);
			return { success: true };
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to join channel.'
			});
		}
	},
	createChannel: async ({ request, locals, params }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const form = await request.formData();
		const name = form.get('name');
		const description = form.get('description');
		const type = form.get('type');
		try {
			await createChannel(params.workspaceId, locals.user.id, {
				name: typeof name === 'string' ? name : '',
				description: typeof description === 'string' ? description : '',
				type: type === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC'
			});
			return { success: true };
		} catch (error) {
			return fail(400, {
				message: error instanceof Error ? error.message : 'Unable to create channel.'
			});
		}
	}
};
