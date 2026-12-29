<script lang="ts">
	import type { ActionData, PageProps } from './$types';
	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
</script>

<section class="mx-auto max-w-2xl px-6 py-8">
	<h1 class="text-2xl font-bold">Notification preferences</h1>
	<form method="post" class="mt-6 space-y-3 rounded-xl border border-white/10 p-5">
		<label class="flex items-center justify-between gap-4">
			<span>Direct messages</span>
			<input name="directMessages" type="checkbox" checked={data.preferences.directMessages} />
		</label>
		<label class="flex items-center justify-between gap-4">
			<span>Group messages</span>
			<input name="groupMessages" type="checkbox" checked={data.preferences.groupMessages} />
		</label>
		<label class="flex items-center justify-between gap-4">
			<span>Channel messages</span>
			<input name="channelMessages" type="checkbox" checked={data.preferences.channelMessages} />
		</label>
		<label class="flex items-center justify-between gap-4">
			<span>Mentions</span>
			<input name="mentions" type="checkbox" checked={data.preferences.mentions} />
		</label>
		<label class="flex items-center justify-between gap-4">
			<span>Replies</span>
			<input name="replies" type="checkbox" checked={data.preferences.replies} />
		</label>
		<label class="flex items-center justify-between gap-4">
			<span>Workspace invitations</span>
			<input name="workspaceInvitations" type="checkbox" checked={data.preferences.workspaceInvitations} />
		</label>
		<button class="mt-3 rounded-md bg-indigo-500 px-4 py-2 text-sm font-semibold">Save</button>
		{#if form?.success}<p class="text-sm text-emerald-400">{form.success}</p>{/if}
		{#if form?.message}<p class="text-sm text-red-400">{form.message}</p>{/if}
	</form>
</section>
