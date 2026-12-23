import { redirect } from '@sveltejs/kit';
import { eq, or } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { db } from '#lib/server/db/index.ts';
import { userContacts, userProfiles } from '#lib/server/db/schema.ts';
import { removeContact } from '#lib/server/profiles.ts';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(302, '/auth/login');
	const pairs = await db
		.select()
		.from(userContacts)
		.where(
			or(eq(userContacts.userId, locals.user.id), eq(userContacts.contactUserId, locals.user.id))
		);
	const contactIds = pairs.map((pair) =>
		pair.userId === locals.user?.id ? pair.contactUserId : pair.userId
	);
	const contacts = [];
	for (const id of contactIds) {
		const profile = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, id) });
		if (profile) contacts.push(profile);
	}
	return { contacts };
};

export const actions: Actions = {
	remove: async ({ request, locals }) => {
		if (!locals.user) redirect(302, '/auth/login');
		const contactId = (await request.formData()).get('userId');
		if (typeof contactId !== 'string') return { success: false };
		await removeContact(locals.user.id, contactId);
		return { success: 'Contact removed.' };
	}
};
