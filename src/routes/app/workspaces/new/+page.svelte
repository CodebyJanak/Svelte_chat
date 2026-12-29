<script lang="ts">
	import type { ActionData } from './$types';
	let { form }: { form: ActionData } = $props();
</script>

<section class="mx-auto max-w-xl px-6 py-8">
	<h1 class="text-2xl font-bold">Create workspace</h1>
	<form method="post" class="mt-6 space-y-4">
		<label class="block">
			<span class="mb-2 block text-sm text-slate-300">Name</span>
			<input
				name="name"
				required
				minlength="2"
				maxlength="80"
				class="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
			/>
		</label>
		<label class="block">
			<span class="mb-2 block text-sm text-slate-300">Description</span>
			<textarea
				name="description"
				maxlength="500"
				rows="4"
				class="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"></textarea>
		</label>
		<button type="submit" class="rounded-md bg-indigo-500 px-4 py-2 font-semibold">Create</button>
		{#if form?.message}<p role="alert" class="text-sm text-red-400">{form.message}</p>{/if}
	</form>
</section>
