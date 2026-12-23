<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();
</script>

<section class="mx-auto max-w-2xl px-6 py-10">
	<div class="rounded-xl border border-white/10 bg-slate-900 p-8">
		<div class="flex items-center gap-5">
			<div
				class="grid size-24 place-items-center overflow-hidden rounded-full bg-slate-800 text-3xl font-bold"
			>
				{#if data.profile.avatarUrl}<img
						src={data.profile.avatarUrl}
						alt=""
						class="size-full object-cover"
					/>{:else}{data.profile.displayName.slice(0, 1).toUpperCase()}{/if}
			</div>
			<div>
				<h1 class="text-3xl font-bold">{data.profile.displayName}</h1>
				<p class="mt-1 text-slate-400">@{data.profile.username}</p>
				<p class="mt-1 text-xs text-slate-500">{data.profile.publicId} · {data.presence}</p>
			</div>
		</div>
		<p class="mt-6 whitespace-pre-wrap text-slate-300">{data.profile.bio || 'No bio yet.'}</p>
		{#if data.ownProfile}
			<a
				href={resolve('/app/settings/profile')}
				class="mt-6 inline-block rounded-lg bg-indigo-500 px-4 py-2 font-semibold"
			>
				Edit profile
			</a>
		{:else}
			<form method="post" action="?/block" class="mt-6">
				<button type="submit" class="rounded-lg border border-red-400/40 px-4 py-2 text-red-400">
					Block user
				</button>
			</form>
		{/if}
	</div>
</section>
