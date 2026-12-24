<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
</script>

<section class="mx-auto max-w-2xl px-6 py-10">
	<h1 class="text-3xl font-bold">Create group</h1>
	<form
		method="post"
		action="?/create"
		class="mt-6 space-y-5 rounded-xl border border-white/10 p-6"
	>
		<label class="block text-sm font-medium">
			Name<input
				name="name"
				minlength="2"
				maxlength="80"
				required
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
			/>
		</label>
		<label class="block text-sm font-medium">
			Description<textarea
				name="description"
				maxlength="500"
				rows="3"
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"></textarea>
		</label>
		<fieldset>
			<legend class="mb-3 text-sm font-medium">Members (select at least 2)</legend>
			<div class="max-h-72 space-y-2 overflow-y-auto">
				{#each data.users as profile (profile.userId)}
					<label class="flex items-center gap-3 rounded-lg border border-white/10 p-3">
						<input type="checkbox" name="memberIds" value={profile.userId} />
						<span>
							<span class="font-semibold">{profile.displayName}</span><span
								class="ml-2 text-sm text-slate-400"
							>
								@{profile.username}
							</span>
						</span>
					</label>
				{/each}
			</div>
		</fieldset>
		<button type="submit" class="rounded-lg bg-indigo-500 px-4 py-3 font-semibold">
			Create group
		</button>
		{#if form?.message}<p role="alert" class="text-sm text-red-400">{form.message}</p>{/if}
	</form>
</section>
