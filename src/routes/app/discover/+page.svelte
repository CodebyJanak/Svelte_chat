<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
</script>

<section class="mx-auto max-w-5xl px-6 py-10">
	<div class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="text-sm font-semibold text-indigo-400">Community</p>
			<h1 class="mt-1 text-3xl font-bold">Discover people</h1>
		</div>
		<form class="flex flex-wrap gap-2" method="get">
			<select name="type" class="rounded-lg border border-white/10 bg-slate-900 px-3 py-2">
				<option value="all">All</option>
				<option value="username">Username</option>
				<option value="publicId">Public ID</option>
				<option value="email">Email</option>
			</select>
			<input
				name="q"
				placeholder="Search users"
				class="w-64 rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
			/>
			<button type="submit" class="rounded-lg bg-indigo-500 px-4 py-2 font-semibold">Search</button>
		</form>
	</div>

	{#if data.rateLimited}
		<p class="mt-8 text-sm text-red-400">Too many searches. Try again shortly.</p>
	{:else if data.results.items.length === 0}
		<div
			class="mt-8 rounded-xl border border-dashed border-white/15 py-16 text-center text-slate-400"
		>
			No public profiles matched this search.
		</div>
	{:else}
		<div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.results.items as item (item.userId)}
				<article class="rounded-xl border border-white/10 bg-slate-900 p-5">
					<div class="flex items-center gap-3">
						<div
							class="grid size-12 place-items-center overflow-hidden rounded-full bg-slate-800 font-bold"
						>
							{#if item.avatarUrl}<img
									src={item.avatarUrl}
									alt=""
									class="size-full object-cover"
								/>{:else}{item.displayName.slice(0, 1).toUpperCase()}{/if}
						</div>
						<div class="min-w-0">
							<h2 class="truncate font-semibold">{item.displayName}</h2>
							<p class="text-sm text-slate-400">@{item.username}</p>
						</div>
					</div>
					<p class="mt-3 text-xs text-slate-500">{item.publicId}</p>
					<div class="mt-4 flex gap-2">
						<a
							href={resolve('/app/profile/[username]', { username: item.username })}
							class="rounded-md border border-white/15 px-3 py-2 text-sm"
						>
							View
						</a>
						<form method="post" action="?/add">
							<input type="hidden" name="userId" value={item.userId} />
							<button
								type="submit"
								class="rounded-md bg-indigo-500 px-3 py-2 text-sm font-semibold"
							>
								Add contact
							</button>
						</form>
						<form method="post" action="?/block">
							<input type="hidden" name="userId" value={item.userId} />
							<button
								type="submit"
								class="rounded-md border border-red-400/40 px-2 py-2 text-xs text-red-400"
							>
								Block
							</button>
						</form>
					</div>
				</article>
			{/each}
		</div>
	{/if}
	{#if form?.message || form?.success}<p class="mt-6 text-sm text-red-400">
			{form?.message ?? form?.success}
		</p>{/if}
</section>
