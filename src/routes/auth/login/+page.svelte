<script lang="ts">
	import type { ActionData } from './$types';
	import { resolve } from '$app/paths';

	let { form }: { form: ActionData } = $props();
	let mode = $state<'signIn' | 'signUp'>('signIn');
</script>

<main class="min-h-screen bg-slate-950 px-6 py-12 text-white">
	<section
		class="mx-auto w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-8 shadow-2xl"
	>
		<a href={resolve('/')} class="text-sm font-semibold text-indigo-400">Connectly</a>
		<h1 class="mt-6 text-3xl font-bold">
			{mode === 'signIn' ? 'Welcome back' : 'Create your account'}
		</h1>

		<div class="mt-6 grid grid-cols-2 rounded-lg bg-slate-950 p-1">
			<button
				type="button"
				class={`rounded-md px-3 py-2 text-sm font-semibold ${mode === 'signIn' ? 'bg-indigo-500' : ''}`}
				onclick={() => (mode = 'signIn')}
			>
				Sign in
			</button>
			<button
				type="button"
				class={`rounded-md px-3 py-2 text-sm font-semibold ${mode === 'signUp' ? 'bg-indigo-500' : ''}`}
				onclick={() => (mode = 'signUp')}
			>
				Register
			</button>
		</div>

		<form method="post" action={mode === 'signIn' ? '?/signIn' : '?/signUp'} class="mt-6 space-y-4">
			{#if mode === 'signUp'}
				<label class="block text-sm font-medium">
					Name
					<input
						name="name"
						autocomplete="name"
						required
						class="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-3 outline-none focus:border-indigo-400"
					/>
				</label>
			{/if}
			<label class="block text-sm font-medium">
				Email
				<input
					type="email"
					name="email"
					autocomplete="email"
					required
					class="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-3 outline-none focus:border-indigo-400"
				/>
			</label>
			<label class="block text-sm font-medium">
				Password
				<input
					type="password"
					name="password"
					autocomplete={mode === 'signIn' ? 'current-password' : 'new-password'}
					required
					minlength="8"
					class="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-3 outline-none focus:border-indigo-400"
				/>
			</label>
			<button
				type="submit"
				class="w-full rounded-lg bg-indigo-500 px-4 py-3 font-semibold transition hover:bg-indigo-400"
			>
				{mode === 'signIn' ? 'Sign in' : 'Create account'}
			</button>
			{#if form?.message}
				<p role="alert" class="text-sm text-red-400">{form.message}</p>
			{/if}
		</form>
	</section>
</main>
