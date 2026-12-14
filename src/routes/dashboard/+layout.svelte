<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { auth } from '../../lib/auth.svelte';
	import ThemeToggle from '../../lib/ThemeToggle.svelte';
	import * as Avatar from '#lib/components/ui/avatar';
	import { Button } from '#lib/components/ui/button';
	import AwardIcon from '@lucide/svelte/icons/award';
	import logo from '#lib/assets/logo.png';
	import LayoutTemplateIcon from '@lucide/svelte/icons/layout-template';
	import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
	import ImageIcon from '@lucide/svelte/icons/image';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const nav = [
		{ href: '/dashboard', label: 'Certificates', icon: AwardIcon },
		{ href: '/dashboard/templates', label: 'Templates', icon: LayoutTemplateIcon },
		{ href: '/dashboard/assets', label: 'Assets', icon: ImageIcon },
		{ href: '/dashboard/programs', label: 'Programs', icon: GraduationCapIcon },
		{ href: '/dashboard/settings', label: 'Settings', icon: SettingsIcon }
	];

	onMount(() => {
		auth.restore();
		if (!auth.user) goto('/', { replaceState: true });
	});

	function signOut() {
		auth.signOut();
		goto('/', { replaceState: true });
	}
</script>

{#if auth.user}
	<div class="bg-muted/30 flex min-h-screen">
		<aside class="bg-background sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r p-5 md:flex">
			<a href="/dashboard" class="flex items-center gap-2 px-2 text-lg font-semibold tracking-tight">
				<img src={logo} alt="" class="size-6 dark:invert" /> Tencert
			</a>

			<Button class="mt-6 h-11 w-full rounded-xl transition-transform active:scale-[0.97]" href="/dashboard">
				<PlusIcon class="size-4" /> Create New
			</Button>

			<nav class="mt-6 flex flex-col gap-0.5" aria-label="Main">
				{#each nav as item (item.href)}
					{@const active =
						item.href === '/dashboard'
							? page.url.pathname === '/dashboard'
							: page.url.pathname.startsWith(item.href)}
					<a
						href={item.href}
						aria-current={active ? 'page' : undefined}
						class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors active:scale-[0.98] {active
							? 'bg-muted text-foreground font-medium'
							: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'}"
					>
						<item.icon class="size-4" />
						{item.label}
					</a>
				{/each}
			</nav>

			<div class="mt-auto space-y-3 border-t pt-4">
				<div class="flex items-center gap-3 px-1">
					<Avatar.Root class="size-9">
						<Avatar.Image src={auth.user.picture} alt="" referrerpolicy="no-referrer" />
						<Avatar.Fallback>{auth.user.name.slice(0, 1)}</Avatar.Fallback>
					</Avatar.Root>
					<div class="min-w-0">
						<p class="truncate text-sm font-medium">{auth.user.name}</p>
						<p class="text-muted-foreground truncate text-xs">{auth.user.email}</p>
					</div>
				</div>
				<Button variant="outline" class="w-full rounded-xl" onclick={signOut}>
					<LogOutIcon class="size-4" /> Sign out
				</Button>
			</div>
		</aside>

		<div class="flex min-w-0 flex-1 flex-col">
			<header class="bg-background/70 sticky top-0 z-20 flex items-center justify-between border-b px-6 py-4 backdrop-blur-xl backdrop-saturate-150 md:px-8">
				<h1 class="text-xl font-semibold tracking-tight">
					{nav.find((n) => n.href === page.url.pathname.replace(/\/$/, ''))?.label ?? 'Dashboard'}
				</h1>
				<div class="flex items-center gap-3">
					<ThemeToggle />
				</div>
			</header>

			<!-- mobile nav -->
			<nav class="bg-background sticky top-[73px] z-10 flex gap-1 overflow-x-auto border-b px-4 py-2 md:hidden">
				{#each nav as item (item.href)}
					<a href={item.href} class="text-muted-foreground hover:text-foreground rounded-md px-3 py-1.5 text-sm whitespace-nowrap">{item.label}</a>
				{/each}
			</nav>

			<main class="w-full flex-1 p-6 md:p-8">
				{@render children()}
			</main>
		</div>
	</div>
{/if}
