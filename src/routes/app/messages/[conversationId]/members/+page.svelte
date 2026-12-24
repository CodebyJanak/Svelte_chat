<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	import { resolve } from '$app/paths';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
</script>

<section class="mx-auto max-w-3xl px-6 py-10">
	<a
		href={resolve('/app/messages/[conversationId]', { conversationId: data.conversation.id })}
		class="text-sm text-slate-400"
	>
		Back to conversation
	</a>
	<h1 class="mt-3 text-3xl font-bold">{data.conversation.name} members</h1>

	<form
		method="post"
		action="?/update"
		class="mt-6 space-y-4 rounded-xl border border-white/10 p-6"
	>
		<label class="block text-sm font-medium">
			Name<input
				name="name"
				value={data.conversation.name ?? ''}
				minlength="2"
				maxlength="80"
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
			/>
		</label>
		<label class="block text-sm font-medium">
			Description<textarea
				name="description"
				maxlength="500"
				rows="3"
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
				>{data.conversation.description ?? ''}</textarea
			>
		</label>
		<button type="submit" class="rounded-lg bg-indigo-500 px-4 py-2 font-semibold">Save</button>
	</form>

	<form method="post" action="?/add" class="mt-6 flex gap-2 rounded-xl border border-white/10 p-4">
		<select
			name="targetId"
			required
			class="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
		>
			<option value="">Select a user</option>
			{#each data.availableUsers as profile (profile.userId)}
				<option value={profile.userId}>{profile.displayName} (@{profile.username})</option>
			{/each}
		</select>
		<button type="submit" class="rounded-lg bg-indigo-500 px-4 py-2 font-semibold">Add</button>
	</form>

	<div class="mt-8 space-y-3">
		{#each data.members as item (item.member.id)}
			<article class="flex items-center justify-between rounded-xl border border-white/10 p-4">
				<div>
					<p class="font-semibold">{item.profile.displayName}</p>
					<p class="text-sm text-slate-400">@{item.profile.username} · {item.member.role}</p>
				</div>
				{#if item.member.role !== 'OWNER'}
					<div class="flex gap-2">
						<form method="post" action="?/transfer">
							<input type="hidden" name="targetId" value={item.profile.userId} /><button
								class="rounded-md border border-white/15 px-3 py-2 text-xs"
							>
								Make owner
							</button>
						</form>
						<form method="post" action="?/remove">
							<input type="hidden" name="targetId" value={item.profile.userId} /><button
								class="rounded-md border border-red-400/40 px-3 py-2 text-xs text-red-400"
							>
								Remove
							</button>
						</form>
					</div>
				{/if}
			</article>
		{/each}
	</div>
	<form method="post" action="?/leave" class="mt-8">
		<button type="submit" class="rounded-lg border border-red-400/40 px-4 py-2 text-red-400">
			Leave group
		</button>
	</form>
	{#if form?.message}<p role="alert" class="mt-4 text-sm text-red-400">{form.message}</p>{/if}
</section>
