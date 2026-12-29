<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	import { resolve } from '$app/paths';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { disconnectSocket, getSocket } from '#lib/client/socket.ts';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
	let replyTo = $state<string | null>(null);
	let editingId = $state<string | null>(null);
	type RealtimeMessage = (typeof data.history.items)[number] & {
		optimistic?: boolean;
		sendFailed?: boolean;
	};
	let messages = $state<RealtimeMessage[]>(untrack(() => [...data.history.items]));
	let messageDraft = $state('');
	let sendError = $state('');
	let connectionState = $state<'Connected' | 'Reconnecting' | 'Disconnected'>('Disconnected');
	let typingUsers = new SvelteMap<string, number>();
	let presence = new SvelteMap<string, string>();
	let typingTimer: ReturnType<typeof setTimeout> | null = null;
	let syncTimer: ReturnType<typeof setTimeout> | null = null;

	function nameForUser(userId: string) {
		return data.members.find((row) => row.member.userId === userId)?.profile.displayName ?? 'User';
	}

	function typingLabel() {
		const names = [...typingUsers.keys()]
			.filter((userId) => userId !== data.member.userId)
			.map(nameForUser);
		if (names.length === 0) return '';
		if (names.length === 1) return `${names[0]} is typing...`;
		if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
		return `${names[0]}, ${names[1]}, and ${names.length - 2} others are typing...`;
	}

	function synchronize() {
		const socket = getSocket();
		const last = [...messages]
			.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
			.at(-1);
		socket.emit(
			'sync:messages',
			{
				conversationId: data.conversation!.id,
				cursor: last ? { createdAt: new Date(last.createdAt).toISOString(), id: last.id } : null
			},
			(response: { ok: boolean; items?: RealtimeMessage[] }) => {
				if (!response.ok || !response.items) return;
				for (const item of response.items) {
					if (!messages.some((existing) => existing.id === item.id)) messages = [...messages, item];
				}
			}
		);
		socket.emit('read:mark', { conversationId: data.conversation!.id });
	}

	function handleSend(event: SubmitEvent) {
		const formElement = event.currentTarget as HTMLFormElement;
		const attachmentInput = formElement.elements.namedItem(
			'attachments'
		) as HTMLInputElement | null;
		if (attachmentInput?.files?.length) return;
		event.preventDefault();
		const content = messageDraft.trim();
		if (!content) return;
		const tempId = crypto.randomUUID();
		const optimistic: RealtimeMessage = {
			id: tempId,
			conversationId: data.conversation!.id,
			senderId: data.member.userId,
			content,
			messageType: 'TEXT',
			replyToMessageId: replyTo,
			editedAt: null,
			deletedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
			sender: {
				id: data.member.userId,
				displayName:
					data.members.find((row) => row.member.userId === data.member.userId)?.profile
						.displayName ?? 'You',
				username:
					data.members.find((row) => row.member.userId === data.member.userId)?.profile.username ??
					'you',
				avatarUrl:
					data.members.find((row) => row.member.userId === data.member.userId)?.profile.avatarUrl ??
					null
			},
			replyPreview: null,
			reactions: [],
			attachments: [],
			optimistic: true
		};
		messages = [...messages, optimistic];
		messageDraft = '';
		sendError = '';
		const socket = getSocket();
		socket.emit(
			'message:send',
			{
				conversationId: data.conversation!.id,
				content,
				replyToMessageId: replyTo ?? undefined,
				tempId
			},
			(response: {
				ok: boolean;
				message?: RealtimeMessage | string;
				tempId?: string;
				error?: string;
			}) => {
				if (!response.ok) {
					messages = messages.map((item) =>
						item.id === tempId ? { ...item, sendFailed: true, optimistic: false } : item
					);
					sendError =
						typeof response.message === 'string'
							? response.message
							: (response.error ?? 'Unable to send message.');
					return;
				}
				if (response.message && typeof response.message !== 'string') {
					messages = messages
						.filter((item) => item.id !== tempId)
						.concat(response.message)
						.filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index);
				}
				replyTo = null;
			}
		);
	}

	function handleTyping() {
		const socket = getSocket();
		socket.emit('typing:start', { conversationId: data.conversation!.id });
		if (typingTimer) clearTimeout(typingTimer);
		typingTimer = setTimeout(() => {
			socket.emit('typing:stop', { conversationId: data.conversation!.id });
		}, 2_000);
	}

	onMount(() => {
		const socket = getSocket();
		socket.on('connect', () => {
			connectionState = 'Connected';
			socket.emit('conversation:join', { conversationId: data.conversation!.id });
			void synchronize();
		});
		socket.on('disconnect', () => {
			connectionState = 'Disconnected';
		});
		socket.on('reconnect_attempt', () => {
			connectionState = 'Reconnecting';
		});
		socket.on('message:new', (message: RealtimeMessage) => {
			if (message.conversationId !== data.conversation!.id) return;
			messages = messages.some((item) => item.id === message.id)
				? messages
				: [...messages, message];
			void synchronize();
		});
		socket.on('message:edited', (message: RealtimeMessage) => {
			messages = messages.map((item) => (item.id === message.id ? { ...item, ...message } : item));
		});
		socket.on('message:deleted', (message: RealtimeMessage) => {
			messages = messages.map((item) =>
				item.id === message.id
					? { ...item, deletedAt: message.deletedAt, content: 'Message deleted' }
					: item
			);
		});
		socket.on(
			'reaction:added',
			(event: { conversationId: string; messageId: string; emoji: string }) => {
				if (event.conversationId !== data.conversation!.id) return;
				messages = messages.map((item) => {
					if (item.id !== event.messageId) return item;
					const reaction = item.reactions.find((row) => row.emoji === event.emoji);
					return {
						...item,
						reactions: reaction
							? item.reactions.map((row) =>
									row.emoji === event.emoji ? { ...row, count: row.count + 1 } : row
								)
							: [...item.reactions, { emoji: event.emoji, count: 1 }]
					};
				});
			}
		);
		socket.on(
			'reaction:removed',
			(event: { conversationId: string; messageId: string; emoji: string }) => {
				if (event.conversationId !== data.conversation!.id) return;
				messages = messages.map((item) =>
					item.id === event.messageId
						? {
								...item,
								reactions: item.reactions
									.filter((row) => row.emoji !== event.emoji)
									.concat(
										item.reactions
											.filter((row) => row.emoji === event.emoji && row.count > 1)
											.map((row) => ({ ...row, count: row.count - 1 }))
									)
							}
						: item
				);
			}
		);
		socket.on('typing:start', (event: { conversationId: string; userId: string }) => {
			if (event.conversationId !== data.conversation!.id) return;
			typingUsers.set(event.userId, Date.now());
		});
		socket.on('typing:stop', (event: { conversationId: string; userId: string }) => {
			if (event.conversationId !== data.conversation!.id) return;
			typingUsers.delete(event.userId);
		});
		socket.on('presence:update', (event: { userId: string; status: string }) => {
			presence.set(event.userId, event.status);
		});

		return () => {
			socket.off('connect');
			socket.off('disconnect');
			socket.off('reconnect_attempt');
			socket.off('message:new');
			socket.off('message:edited');
			socket.off('message:deleted');
			socket.off('reaction:added');
			socket.off('reaction:removed');
			socket.off('typing:start');
			socket.off('typing:stop');
			socket.off('presence:update');
			socket.emit('conversation:leave', { conversationId: data.conversation!.id });
		};
	});

	onDestroy(() => {
		if (typingTimer) clearTimeout(typingTimer);
		if (syncTimer) clearTimeout(syncTimer);
		disconnectSocket();
	});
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
			<p class="mt-1 text-xs text-slate-500">{connectionState}</p>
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
		{#if messages.length === 0}
			<p class="py-16 text-center text-slate-400">No messages yet. Start the conversation.</p>
		{/if}
		{#each [...messages].reverse() as item (item.id)}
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
						{#if item.attachments?.length}
							<div class="mt-3 space-y-2">
								{#each item.attachments as attachment (attachment.id)}
									<div
										class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950 px-3 py-2"
									>
										<div class="min-w-0">
											<p class="truncate text-sm font-medium">{attachment.originalFileName}</p>
											<p class="text-xs text-slate-500">
												{attachment.mimeType} · {Math.ceil(attachment.fileSize / 1024)} KB
											</p>
										</div>
										<div class="flex gap-3 text-xs">
											{#if data.attachmentsEnabled}
												<a
													href={resolve('/app/attachments/[attachmentId]', {
														attachmentId: attachment.id
													})}
													class="text-indigo-400"
												>
													Download
												</a>
											{:else}
												<span class="text-slate-500">Unavailable</span>
											{/if}
											{#if data.attachmentsEnabled && attachment.status === 'UPLOADED' && (item.sender.id === data.member.userId || data.member.role !== 'MEMBER')}
												<form method="post" action="?/attachmentDelete">
													<input type="hidden" name="attachmentId" value={attachment.id} />
													<button type="submit" class="text-red-400">Remove</button>
												</form>
											{/if}
										</div>
									</div>
								{/each}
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
						{#if item.optimistic}<span class="mt-2 block text-xs text-slate-500">
								Sending...
							</span>{/if}
						{#if item.sendFailed}<span class="mt-2 block text-xs text-red-400">
								Failed to send
							</span>{/if}
					</div>
				</div>
			</article>
		{/each}
	</div>

	{#if typingLabel()}
		<p class="border-t border-white/10 pt-3 text-sm text-slate-400">{typingLabel()}</p>
	{/if}
	<form
		method="post"
		action="?/send"
		enctype="multipart/form-data"
		onsubmit={handleSend}
		class="border-t border-white/10 py-4"
	>
		{#if replyTo}<div class="mb-2 flex items-center justify-between text-xs text-slate-400">
				<span>Reply attached</span><button type="button" onclick={() => (replyTo = null)}>
					Cancel
				</button>
			</div>
			<input type="hidden" name="replyToMessageId" value={replyTo} />{/if}
		<div class="flex gap-2">
			<textarea
				name="content"
				bind:value={messageDraft}
				oninput={handleTyping}
				maxlength="4000"
				rows="2"
				placeholder="Write a message"
				class="min-w-0 flex-1 resize-none rounded-lg border border-white/10 bg-slate-900 px-3 py-3 outline-none"
			></textarea>
			<button type="submit" class="self-end rounded-lg bg-indigo-500 px-4 py-3 font-semibold">
				Send
			</button>
		</div>
		{#if data.attachmentsEnabled}
			<label class="mt-2 block text-xs text-slate-400">
				Attachments (up to 5)
				<input name="attachments" type="file" multiple class="mt-1 block text-sm text-slate-300" />
			</label>
		{:else}
			<p class="mt-2 text-xs text-slate-500">File attachments are disabled on this deployment.</p>
		{/if}
		{#if form?.message}<p role="alert" class="mt-2 text-sm text-red-400">{form.message}</p>{/if}
		{#if sendError}<p role="alert" class="mt-2 text-sm text-red-400">{sendError}</p>{/if}
	</form>
</section>
