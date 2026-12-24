<script lang="ts">
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="mx-auto max-w-xl px-6 py-10">
	<h1 class="text-3xl font-bold">New direct conversation</h1>
	<p class="mt-2 text-slate-400">Enter a username or public user ID from a profile.</p>
	<form method="post" action="?/create" class="mt-6 rounded-xl border border-white/10 p-6">
		<label class="block text-sm font-medium">
			User ID
			<input
				name="targetUserId"
				required
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
			/>
		</label>
		<button type="submit" class="mt-5 rounded-lg bg-indigo-500 px-4 py-3 font-semibold">
			Start conversation
		</button>
		{#if form?.message}<p role="alert" class="mt-4 text-sm text-red-400">{form.message}</p>{/if}
	</form>
</section>
