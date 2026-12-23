<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();
</script>

<main class="min-h-screen bg-slate-950 text-white">
	<section class="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-6 py-16">
		<div class="max-w-2xl">
			<p class="mb-4 text-sm font-semibold tracking-[0.24em] text-indigo-400 uppercase">
				Connectly
			</p>
			<h1 class="text-5xl font-bold tracking-tight sm:text-6xl">
				One place for every conversation.
			</h1>
			<p class="mt-6 max-w-xl text-lg leading-8 text-slate-300">
				A secure foundation for direct messages, workspaces, channels, and communities.
			</p>
			<div class="mt-8">
				{#if data.user}
					<a
						href={resolve('/app')}
						class="rounded-lg bg-indigo-500 px-5 py-3 font-semibold text-white transition hover:bg-indigo-400"
					>
						Open Connectly
					</a>
				{:else}
					<a
						href={resolve('/auth/login')}
						class="rounded-lg bg-indigo-500 px-5 py-3 font-semibold text-white transition hover:bg-indigo-400"
					>
						Sign in
					</a>
				{/if}
			</div>
		</div>
	</section>
</main>
