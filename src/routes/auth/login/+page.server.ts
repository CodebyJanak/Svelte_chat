import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { auth } from '#lib/server/auth.ts';
import { APIError } from 'better-auth/api';

const field = (form: FormData, name: string): string => {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(302, '/app');
	return {};
};

export const actions: Actions = {
	signIn: async ({ request }) => {
		const form = await request.formData();
		const email = field(form, 'email');
		const password = field(form, 'password');

		if (!email || !password) {
			return fail(400, { message: 'Email and password are required.' });
		}

		try {
			await auth.api.signInEmail({
				body: { email, password, callbackURL: '/app' },
				headers: request.headers
			});
		} catch (error) {
			if (error instanceof APIError) {
				return fail(400, { message: error.message || 'Sign-in failed.' });
			}
			return fail(500, { message: 'Unable to sign in right now.' });
		}

		redirect(303, '/app');
	},
	signUp: async ({ request }) => {
		const form = await request.formData();
		const name = field(form, 'name');
		const email = field(form, 'email');
		const password = field(form, 'password');

		if (!name || !email || !password) {
			return fail(400, { message: 'Name, email, and password are required.' });
		}
		if (password.length < 8) {
			return fail(400, { message: 'Password must be at least 8 characters.' });
		}

		try {
			await auth.api.signUpEmail({
				body: { name, email, password, callbackURL: '/app' },
				headers: request.headers
			});
		} catch (error) {
			if (error instanceof APIError) {
				return fail(400, { message: error.message || 'Registration failed.' });
			}
			return fail(500, { message: 'Unable to create your account right now.' });
		}

		redirect(303, '/app');
	}
};
