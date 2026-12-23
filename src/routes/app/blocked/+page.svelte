<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<section class="mx-auto max-w-4xl px-6 py-10">
	<h1 class="text-3xl font-bold">Blocked users</h1>
	{#if data.blocks.length === 0}<p class="mt-8 text-slate-400">No blocked users.</p>{/if}
	{#each data.blocks as item (item.block.id)}
		<article class="mt-4 flex items-center justify-between rounded-xl border border-white/10 p-5">
			<div>
				<p class="font-semibold">{item.profile.displayName}</p>
				<p class="text-sm text-slate-400">@{item.profile.username}</p>
			</div>
			<form method="post" action="?/unblock">
				<input type="hidden" name="userId" value={item.profile.userId} /><button
					class="rounded-md border border-white/15 px-3 py-2 text-sm"
				>
					Unblock
				</button>
			</form>
		</article>
	{/each}
</section>
