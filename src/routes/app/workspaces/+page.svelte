<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: { data: PageProps['data'] } = $props();
</script>

<section class="mx-auto max-w-5xl px-6 py-8">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl font-bold">Workspaces</h1>
		<a
			href={resolve('/app/workspaces/new')}
			class="rounded-md bg-indigo-500 px-4 py-2 font-semibold"
		>
			Create workspace
		</a>
	</div>

	<h2 class="mt-8 text-lg font-semibold">Your workspaces</h2>
	<div class="mt-3 grid gap-3 sm:grid-cols-2">
		{#each data.workspaces as row (row.workspace.id)}
			<a
				href={resolve('/app/workspaces/[workspaceId]', { workspaceId: row.workspace.id })}
				class="rounded-xl border border-white/10 p-4 hover:border-indigo-400"
			>
				<p class="font-semibold">{row.workspace.name}</p>
				<p class="mt-1 text-sm text-slate-400">{row.member.role}</p>
			</a>
		{:else}
			<p class="text-sm text-slate-400">You have not joined a workspace yet.</p>
		{/each}
	</div>

	<h2 class="mt-8 text-lg font-semibold">Discover</h2>
	<div class="mt-3 grid gap-3 sm:grid-cols-2">
		{#each data.discoverable as workspace (workspace.id)}
			<article class="rounded-xl border border-white/10 p-4">
				<p class="font-semibold">{workspace.name}</p>
				<p class="mt-1 text-sm text-slate-400">{workspace.description || 'No description'}</p>
				<form method="post" action="?/join" class="mt-3">
					<input type="hidden" name="workspaceId" value={workspace.id} />
					<button class="rounded-md border border-white/15 px-3 py-1 text-sm">Join</button>
				</form>
			</article>
		{:else}
			<p class="text-sm text-slate-400">No more workspaces to discover.</p>
		{/each}
	</div>
</section>
