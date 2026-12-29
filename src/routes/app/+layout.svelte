<script lang="ts">
	import type { LayoutProps } from './$types';
	import { resolve } from '$app/paths';

	let { children }: LayoutProps = $props();
</script>

<main class="min-h-screen bg-slate-950 text-white">
	<header class="border-b border-white/10 px-6 py-4">
		<div class="mx-auto flex max-w-6xl items-center justify-between">
			<a href={resolve('/app')} class="font-bold text-indigo-400">Connectly</a>
			<nav
				class="flex items-center gap-4 text-sm text-slate-300"
				aria-label="Application navigation"
			>
				<a class="hover:text-white" href={resolve('/app/messages')}>Messages</a>
				<a class="hover:text-white" href={resolve('/app/workspaces')}>Workspaces</a>
				<a class="hover:text-white" href={resolve('/app/discover')}>Discover</a>
				<a class="hover:text-white" href={resolve('/app/friends')}>Friends</a>
				<a class="hover:text-white" href={resolve('/app/friends/requests')}>Requests</a>
				<a class="hover:text-white" href={resolve('/app/settings/profile')}>Profile</a>
			</nav>
		</div>
	</header>
	{@render children()}
</main>
