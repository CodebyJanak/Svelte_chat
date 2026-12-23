<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();
</script>

<section class="mx-auto max-w-5xl px-6 py-10">
	<div class="flex items-end justify-between">
		<div>
			<p class="text-sm font-semibold text-indigo-400">Network</p>
			<h1 class="mt-1 text-3xl font-bold">Friends</h1>
		</div>
		<a href={resolve('/app/friends/requests')} class="text-sm text-indigo-400">View requests</a>
	</div>
	{#if data.contacts.length === 0}
		<div
			class="mt-8 rounded-xl border border-dashed border-white/15 py-16 text-center text-slate-400"
		>
			No contacts yet. <a href={resolve('/app/discover')} class="text-indigo-400">
				Discover people
			</a>
		</div>
	{:else}
		<div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.contacts as profile (profile.userId)}
				<article class="rounded-xl border border-white/10 p-5">
					<h2 class="font-semibold">{profile.displayName}</h2>
					<p class="text-sm text-slate-400">@{profile.username}</p>
					<div class="mt-4 flex gap-2">
						<a
							href={resolve('/app/profile/[username]', { username: profile.username })}
							class="rounded-md border border-white/15 px-3 py-2 text-sm"
						>
							View
						</a>
						<form method="post" action="?/remove">
							<input type="hidden" name="userId" value={profile.userId} />
							<button
								type="submit"
								class="rounded-md border border-red-400/40 px-3 py-2 text-sm text-red-400"
							>
								Remove
							</button>
						</form>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</section>
