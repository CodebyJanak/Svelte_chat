<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();
</script>

<section class="mx-auto max-w-5xl px-6 py-8">
	<div class="flex items-center justify-between">
		<h1 class="text-3xl font-bold">Messages</h1>
		<div class="flex gap-2">
			<a
				href={resolve('/app/messages/new')}
				class="rounded-lg border border-white/15 px-3 py-2 text-sm"
			>
				New direct
			</a>
			<a
				href={resolve('/app/messages/group/new')}
				class="rounded-lg bg-indigo-500 px-3 py-2 text-sm font-semibold"
			>
				New group
			</a>
		</div>
	</div>

	{#if data.conversations.length === 0}
		<div
			class="mt-8 rounded-xl border border-dashed border-white/15 py-16 text-center text-slate-400"
		>
			No conversations yet.
		</div>
	{:else}
		<div class="mt-6 grid gap-3">
			{#each data.conversations as conversation (conversation.id)}
				<a
					href={resolve('/app/messages/[conversationId]', { conversationId: conversation.id })}
					class="flex items-center justify-between rounded-xl border border-white/10 p-4 hover:bg-slate-900"
				>
					<div class="min-w-0">
						<p class="font-semibold">
							{conversation.type === 'DIRECT'
								? (conversation.directProfile?.displayName ?? 'Direct conversation')
								: conversation.name}
						</p>
						<p class="mt-1 truncate text-sm text-slate-400">
							{conversation.latestMessage?.content ?? 'No messages yet'}
						</p>
					</div>
					{#if conversation.unreadCount > 0}
						<span
							class="ml-4 grid min-w-7 place-items-center rounded-full bg-indigo-500 px-2 py-1 text-xs"
						>
							{conversation.unreadCount}
						</span>
					{/if}
				</a>
			{/each}
		</div>
	{/if}
</section>
