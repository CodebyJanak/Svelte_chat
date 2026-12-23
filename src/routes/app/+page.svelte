<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();
</script>

<main class="min-h-screen bg-slate-950 text-white">
	<header class="border-b border-white/10 px-6 py-4">
		<div class="mx-auto flex max-w-6xl items-center justify-between">
			<a href={resolve('/')} class="font-bold text-indigo-400">Connectly</a>
			<form method="post" action="?/signOut">
				<button type="submit" class="rounded-md border border-white/15 px-3 py-2 text-sm">
					Sign out
				</button>
			</form>
		</div>
	</header>
	<section class="mx-auto max-w-6xl px-6 py-12">
		<h1 class="text-3xl font-bold">Welcome, {data.user.name}</h1>
		<p class="mt-3 text-slate-400">
			Phase 1 is complete. Direct messages and workspaces will be added in later phases.
		</p>
	</section>
</main>
