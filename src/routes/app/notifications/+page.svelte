<script lang="ts">
	import type { PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data }: PageProps = $props();

	function label(type: string) {
		if (type === 'DIRECT_MESSAGE') return 'New direct message';
		if (type === 'GROUP_MESSAGE') return 'New group message';
		if (type === 'CHANNEL_MESSAGE') return 'New channel message';
		if (type === 'MENTION') return 'You were mentioned';
		if (type === 'REPLY') return 'Someone replied';
		if (type === 'WORKSPACE_INVITATION') return 'Workspace invitation';
		return 'Workspace membership update';
	}
</script>

<section class="mx-auto max-w-3xl px-6 py-8">
	<div class="flex items-center justify-between">
		<h1 class="text-2xl font-bold">Notifications</h1>
		<form method="post" action="?/readAll">
			<button class="rounded-md border border-white/15 px-3 py-2 text-sm">Mark all read</button>
		</form>
	</div>
	<div class="mt-6 space-y-3">
		{#each data.notifications.items as notification (notification.id)}
			<article class={`rounded-xl border p-4 ${notification.isRead ? 'border-white/10' : 'border-indigo-400/60 bg-indigo-950/20'}`}>
				<p class="font-semibold">{label(notification.type)}</p>
				<p class="mt-1 text-xs text-slate-500">{new Date(notification.createdAt).toLocaleString()}</p>
				{#if notification.conversationId}
					<a
						href={resolve('/app/messages/[conversationId]', { conversationId: notification.conversationId })}
						class="mt-3 inline-block text-sm text-indigo-400"
					>
						Open conversation
					</a>
				{/if}
				{#if !notification.isRead}
					<form method="post" action="?/read" class="mt-2">
						<input type="hidden" name="notificationId" value={notification.id} />
						<button class="text-xs text-slate-400">Mark read</button>
					</form>
				{/if}
			</article>
		{:else}
			<p class="py-16 text-center text-slate-400">No notifications yet.</p>
		{/each}
	</div>
	{#if data.notifications.nextCursor}
		<a
			href={`?cursor=${data.notifications.nextCursor}`}
			class="mt-6 inline-block rounded-md border border-white/15 px-3 py-2 text-sm"
		>
			Older notifications
		</a>
	{/if}
</section>
