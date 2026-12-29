<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
</script>

<section class="mx-auto max-w-6xl px-6 py-8">
	<header>
		<h1 class="text-2xl font-bold">{data.workspace.name}</h1>
		<p class="mt-1 text-sm text-slate-400">{data.workspace.description || 'No description'}</p>
		<p class="mt-2 text-xs text-slate-500">{data.members.length} members</p>
	</header>

	<div class="mt-8 grid gap-6 md:grid-cols-[240px_1fr]">
		<aside>
			<h2 class="font-semibold">Channels</h2>
			<div class="mt-3 space-y-2">
				{#each data.channels as channel (channel.id)}
					<div class="flex items-center gap-2">
						<a
							href={resolve('/app/messages/[conversationId]', {
								conversationId: channel.conversationId
							})}
							class="flex-1 rounded-lg border border-white/10 px-3 py-2 hover:border-indigo-400"
						>
							<span class="font-medium"># {channel.name}</span>
							<span class="ml-2 text-xs text-slate-500">{channel.type}</span>
						</a>
						{#if channel.type === 'PUBLIC'}
							<form method="post" action="?/joinChannel">
								<input type="hidden" name="channelId" value={channel.id} />
								<button type="submit" class="text-xs text-indigo-300">Join</button>
							</form>
						{/if}
					</div>
				{/each}
			</div>
		</aside>

		<div>
			{#if data.member.role !== 'MEMBER'}
				<h2 class="font-semibold">Create channel</h2>
				<form
					method="post"
					action="?/createChannel"
					class="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_120px_auto]"
				>
					<input
						name="name"
						required
						minlength="2"
						maxlength="80"
						placeholder="channel-name"
						class="rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
					/>
					<input
						name="description"
						maxlength="500"
						placeholder="Description"
						class="rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
					/>
					<select name="type" class="rounded-lg border border-white/10 bg-slate-900 px-3 py-2">
						<option value="PUBLIC">Public</option>
						<option value="PRIVATE">Private</option>
					</select>
					<button class="rounded-md bg-indigo-500 px-3 py-2">Create</button>
				</form>
			{/if}

			<h2 class="mt-8 font-semibold">Members</h2>
			<div class="mt-3 grid gap-2 sm:grid-cols-2">
				{#each data.members as row (row.member.id)}
					<div class="rounded-lg border border-white/10 px-3 py-2">
						<span class="font-medium">{row.profile.displayName}</span>
						<span class="ml-2 text-xs text-slate-500">{row.member.role}</span>
					</div>
				{/each}
			</div>
			{#if form?.message}<p role="alert" class="mt-4 text-sm text-red-400">{form.message}</p>{/if}
		</div>
	</div>
</section>
