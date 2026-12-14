<script lang="ts">
	import logo from '#lib/assets/logo.png';
	import { ModeWatcher } from 'mode-watcher';
	import type { LayoutProps } from './$types';
	import '../app.css';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={logo} />
</svelte:head>

<ModeWatcher />

{@render children()}
