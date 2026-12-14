<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { auth } from '../lib/auth.svelte';
	import { Button } from '#lib/components/ui/button';
	import ThemeToggle from '../lib/ThemeToggle.svelte';

	let error = $state('');
	let busy = $state(false);

	$effect(() => {
		if (auth.user) goto('/dashboard/programs', { replaceState: true });
	});

	async function signIn() {
		busy = true;
		error = '';
		try {
			await auth.signIn();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Sign-in failed';
		} finally {
			busy = false;
		}
	}

	onMount(() => {
		auth.init().catch((e: Error) => (error = e.message));
	});
</script>

<div class="fixed top-4 right-4"><ThemeToggle /></div>

<main class="flex min-h-screen flex-col items-center justify-center gap-8 p-6 text-center">
	<div class="space-y-2">
		<h1 class="text-3xl font-medium tracking-tight">Tencert</h1>
		<p class="text-muted-foreground text-sm">Sign in to continue</p>
	</div>

	<Button class="h-11 w-80 rounded-full" disabled={!auth.ready || busy} onclick={signIn}>
		{busy ? 'Signing in…' : 'Continue with Google'}
	</Button>
	<p class="text-muted-foreground -mt-4 max-w-xs text-xs">Also connects Google Drive so templates and assets can be saved.</p>

	{#if error}
		<p class="text-destructive text-sm">{error}</p>
	{/if}
</main>
