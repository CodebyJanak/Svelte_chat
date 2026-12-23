<script lang="ts">
	import type { ActionData, PageProps } from './$types';

	let { data, form }: { data: PageProps['data']; form: ActionData } = $props();
	let profile = $derived(data.profile);
</script>

<section class="mx-auto max-w-3xl px-6 py-10">
	<div class="mb-8 flex items-center gap-4">
		<div
			class="grid size-20 place-items-center overflow-hidden rounded-full bg-slate-800 text-2xl font-bold"
		>
			{#if profile?.avatarUrl}
				<img src={profile.avatarUrl} alt="" class="size-full object-cover" />
			{:else}
				{profile?.displayName.slice(0, 1).toUpperCase()}
			{/if}
		</div>
		<div>
			<h1 class="text-3xl font-bold">Profile settings</h1>
			<p class="mt-1 text-slate-400">{profile?.publicId}</p>
		</div>
	</div>

	<form method="post" action="?/update" class="space-y-5 rounded-xl border border-white/10 p-6">
		<label class="block text-sm font-medium">
			Display name
			<input
				name="displayName"
				value={profile?.displayName ?? ''}
				maxlength="60"
				required
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
			/>
		</label>
		<label class="block text-sm font-medium">
			Username
			<div class="mt-2 flex rounded-lg border border-white/10 bg-slate-900">
				<span class="px-3 py-3 text-slate-500">@</span>
				<input
					name="username"
					value={profile?.username ?? ''}
					minlength="3"
					maxlength="30"
					pattern="[A-Za-z0-9_]+"
					required
					class="min-w-0 flex-1 py-3 pr-3 outline-none"
				/>
			</div>
		</label>
		<label class="block text-sm font-medium">
			Bio
			<textarea
				name="bio"
				value={profile?.bio ?? ''}
				maxlength="500"
				rows="4"
				class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"></textarea>
		</label>
		<div class="grid gap-4 sm:grid-cols-2">
			<label class="block text-sm font-medium">
				Status preference
				<select
					name="statusPreference"
					class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
				>
					<option value="offline" selected={profile?.statusPreference === 'offline'}>
						Offline
					</option>
					<option value="online" selected={profile?.statusPreference === 'online'}>Online</option>
					<option value="away" selected={profile?.statusPreference === 'away'}>Away</option>
					<option value="do_not_disturb" selected={profile?.statusPreference === 'do_not_disturb'}>
						Do Not Disturb
					</option>
				</select>
			</label>
			<label class="block text-sm font-medium">
				Discovery
				<select
					name="discoveryEnabled"
					class="mt-2 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-3"
				>
					<option value="true" selected={profile?.discoveryEnabled}>Discoverable</option>
					<option value="false" selected={!profile?.discoveryEnabled}>Hidden</option>
				</select>
			</label>
		</div>
		<button type="submit" class="rounded-lg bg-indigo-500 px-5 py-3 font-semibold">
			Save profile
		</button>
	</form>

	<div class="mt-6 grid gap-4 sm:grid-cols-2">
		<form
			method="post"
			action="?/avatar"
			enctype="multipart/form-data"
			class="rounded-xl border border-white/10 p-6"
		>
			<h2 class="font-semibold">Avatar</h2>
			<input
				type="file"
				name="avatar"
				accept="image/jpeg,image/png,image/webp"
				required
				class="mt-3 block w-full text-sm"
			/>
			<button type="submit" class="mt-4 rounded-lg border border-white/15 px-4 py-2">Upload</button>
		</form>
		<form method="post" action="?/removeAvatar" class="rounded-xl border border-white/10 p-6">
			<h2 class="font-semibold">Remove avatar</h2>
			<button type="submit" class="mt-4 rounded-lg border border-red-400/40 px-4 py-2 text-red-400">
				Remove
			</button>
		</form>
	</div>

	{#if form?.message || form?.success}
		<p role="status" class={`mt-5 text-sm ${form?.message ? 'text-red-400' : 'text-emerald-400'}`}>
			{form?.message ?? form?.success}
		</p>
	{/if}
</section>
