<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
	let replyTo = $state<string | null>(null);
	let editingId = $state<string | null>(null);
</script>

<section class="mx-auto flex h-[calc(100vh-73px)] max-w-5xl flex-col px-3 sm:px-6">
	<header class="flex items-center justify-between border-b border-white/10 py-4">
		<div>
			<a href={resolve('/app/messages')} class="mr-3 text-sm text-slate-400 sm:hidden">Back</a>
			<h1 class="inline text-xl font-bold">
				{data.conversation?.type === 'DIRECT'
					? (data.members.find((row) => row.member.userId !== data.member.userId)?.profile
							.displayName ?? 'Direct conversation')
					: data.conversation?.name}
			</h1>
		</div>
		{#if data.conversation?.type === 'GROUP'}
			<a
				href={resolve('/app/messages/[conversationId]/members', {
					conversationId: data.conversation.id
				})}
				class="rounded-md border border-white/15 px-3 py-2 text-sm"
			>
				Members
			</a>
		{/if}
	</header>

	<div class="min-h-0 flex-1 space-y-4 overflow-y-auto py-5">
		{#if data.history.items.length === 0}
			<p class="py-16 text-center text-slate-400">No messages yet. Start the conversation.</p>
		{/if}
		{#each [...data.history.items].reverse() as item (item.id)}
			<article class="rounded-xl border border-white/10 p-4">
				<div class="flex items-start gap-3">
					<div
						class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-800 text-sm font-bold"
					>
						{#if item.sender.avatarUrl}<img
								src={item.sender.avatarUrl}
								alt=""
								class="size-full object-cover"
							/>{:else}{item.sender.displayName.slice(0, 1).toUpperCase()}{/if}
					</div>
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-baseline gap-2">
							<p class="font-semibold">{item.sender.displayName}</p>
							<time class="text-xs text-slate-500">
								{new Date(item.createdAt).toLocaleTimeString()}
							</time>
							{#if item.editedAt}<span class="text-xs text-slate-500">(edited)</span>{/if}
						</div>
						{#if item.replyPreview}
							<div
								class="mt-2 rounded-lg border-l-2 border-indigo-400 bg-slate-900 px-3 py-2 text-xs text-slate-400"
							>
								Replying to {item.replyPreview.senderName}: {item.replyPreview.content}
							</div>
						{/if}
						{#if editingId === item.id}
							<form method="post" action="?/edit" class="mt-3">
								<input type="hidden" name="messageId" value={item.id} />
								<textarea
									name="content"
									required
									maxlength="4000"
									rows="3"
									class="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
									>{item.deletedAt ? '' : item.content}</textarea
								>
								<button type="submit" class="mt-2 rounded-md bg-indigo-500 px-3 py-2 text-sm">
									Save
								</button>
								<button
									type="button"
									class="ml-2 text-sm text-slate-400"
									onclick={() => (editingId = null)}
								>
									Cancel
								</button>
							</form>
						{:else}
							<p
								class={`mt-2 whitespace-pre-wrap text-slate-200 ${item.deletedAt ? 'italic' : ''}`}
							>
								{item.content}
							</p>
						{/if}
						{#if item.reactions.length > 0}
							<div class="mt-3 flex gap-2">
								{#each item.reactions as reaction (reaction.emoji)}
									<form method="post" action="?/removeReaction">
										<input type="hidden" name="messageId" value={item.id} />
										<input type="hidden" name="emoji" value={reaction.emoji} />
										<button class="rounded-full border border-white/10 px-2 py-1 text-xs">
											{reaction.emoji}
											{reaction.count}
										</button>
									</form>
								{/each}
							</div>
						{/if}
						{#if !item.deletedAt}
							<div class="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
								<button type="button" onclick={() => (replyTo = item.id)}>Reply</button>
								{#if item.sender.id === data.member.userId}
									<button type="button" onclick={() => (editingId = item.id)}>Edit</button>
								{/if}
								{#if item.sender.id === data.member.userId || data.member.role !== 'MEMBER'}
									<form method="post" action="?/delete">
										<input type="hidden" name="messageId" value={item.id} /><button type="submit">
											Delete
										</button>
									</form>
								{/if}
								<form method="post" action="?/react" class="flex gap-1">
									<input type="hidden" name="messageId" value={item.id} />
									<button name="emoji" value="👍" type="submit">👍</button>
									<button name="emoji" value="❤️" type="submit">❤️</button>
									<button name="emoji" value="😂" type="submit">😂</button>
								</form>
							</div>
						{/if}
					</div>
				</div>
			</article>
		{/each}
	</div>

	<form method="post" action="?/send" class="border-t border-white/10 py-4">
		{#if replyTo}<div class="mb-2 flex items-center justify-between text-xs text-slate-400">
				<span>Reply attached</span><button type="button" onclick={() => (replyTo = null)}>
					Cancel
				</button>
			</div>
			<input type="hidden" name="replyToMessageId" value={replyTo} />{/if}
		<div class="flex gap-2">
			<textarea
				name="content"
				required
				maxlength="4000"
				rows="2"
				placeholder="Write a message"
				class="min-w-0 flex-1 resize-none rounded-lg border border-white/10 bg-slate-900 px-3 py-3 outline-none"
			></textarea>
			<button type="submit" class="self-end rounded-lg bg-indigo-500 px-4 py-3 font-semibold">
				Send
			</button>
		</div>
		{#if form?.message}<p role="alert" class="mt-2 text-sm text-red-400">{form.message}</p>{/if}
	</form>
</section>
