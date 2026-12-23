<script lang="ts">
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<section class="mx-auto max-w-4xl px-6 py-10">
	<h1 class="text-3xl font-bold">Contact requests</h1>
	<div class="mt-8 grid gap-8 md:grid-cols-2">
		<section>
			<h2 class="font-semibold">Incoming</h2>
			{#if data.incoming.length === 0}<p class="mt-4 text-sm text-slate-400">
					No incoming requests.
				</p>{/if}
			{#each data.incoming as item (item.request.id)}
				<article class="mt-4 rounded-xl border border-white/10 p-5">
					<p class="font-semibold">{item.profile.displayName}</p>
					<p class="text-sm text-slate-400">@{item.profile.username}</p>
					<div class="mt-4 flex gap-2">
						<form method="post" action="?/accept">
							<input type="hidden" name="requestId" value={item.request.id} /><button
								class="rounded-md bg-indigo-500 px-3 py-2 text-sm"
							>
								Accept
							</button>
						</form>
						<form method="post" action="?/reject">
							<input type="hidden" name="requestId" value={item.request.id} /><button
								class="rounded-md border border-white/15 px-3 py-2 text-sm"
							>
								Reject
							</button>
						</form>
					</div>
				</article>
			{/each}
		</section>
		<section>
			<h2 class="font-semibold">Outgoing</h2>
			{#if data.outgoing.length === 0}<p class="mt-4 text-sm text-slate-400">
					No outgoing requests.
				</p>{/if}
			{#each data.outgoing as item (item.request.id)}
				<article class="mt-4 rounded-xl border border-white/10 p-5">
					<p class="font-semibold">{item.profile.displayName}</p>
					<p class="text-sm text-slate-400">@{item.profile.username}</p>
					<form method="post" action="?/cancel" class="mt-4">
						<input type="hidden" name="requestId" value={item.request.id} /><button
							class="rounded-md border border-white/15 px-3 py-2 text-sm"
						>
							Cancel
						</button>
					</form>
				</article>
			{/each}
		</section>
	</div>
</section>
