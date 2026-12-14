<script lang="ts">
	import { onMount } from 'svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import { Button } from '#lib/components/ui/button';
	import { auth } from '../../../lib/auth.svelte';
	import { connect, listTemplates, readTemplateHtml, getCachedTemplates, peekHtml, type DriveTemplate } from '../../../lib/drive';

	let templates = $state<DriveTemplate[]>([]);
	let html = $state<Record<string, string>>({});
	let loading = $state(false);
	let loaded = $state(false);
	let error = $state('');
	let widths = $state<Record<string, number>>({});
	const VIEW_W = 900; // virtual viewport the template is laid out in

	const connected = $derived(!!auth.accessToken);

	async function load() {
		loading = true;
		error = '';
		try {
			templates = await listTemplates();
			loaded = true;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = false;
		}
	}

	async function reconnect() {
		try {
			await connect();
			await load();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		}
	}

	function hydrate(list: DriveTemplate[]) {
		for (const t of list) {
			const h = peekHtml(t.fileId, t.modifiedTime);
			if (h !== undefined) html[t.id] = h;
		}
	}

	/** Fetch a preview only when its card scrolls into view. */
	function lazy(node: HTMLElement, t: DriveTemplate) {
		const io = new IntersectionObserver(
			(entries) => {
				if (!entries[0].isIntersecting) return;
				io.disconnect();
				if (t.fileId && html[t.id] === undefined)
					readTemplateHtml(t.fileId, t.modifiedTime).then((h) => (html[t.id] = h)).catch(() => {});
			},
			{ rootMargin: '200px' }
		);
		io.observe(node);
		return { destroy: () => io.disconnect() };
	}

	// show the saved list instantly, then refresh from Drive in the background
	onMount(() => {
		const cached = getCachedTemplates();
		if (cached) {
			templates = cached;
			loaded = true;
			hydrate(cached);
		}
		if (connected) void load().then(() => hydrate(templates));
	});

	const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
	function ago(iso: string) {
		const s = (new Date(iso).getTime() - Date.now()) / 1000;
		const units: [Intl.RelativeTimeFormatUnit, number][] = [
			['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]
		];
		for (const [u, n] of units) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
		return 'just now';
	}
</script>

<section aria-labelledby="templates-h">
	<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 id="templates-h" class="text-base font-semibold tracking-tight">Templates</h2>
			<p class="text-muted-foreground mt-0.5 text-sm">
				{loaded ? `${templates.length} template${templates.length === 1 ? '' : 's'}` : 'From Google Drive'}
			</p>
		</div>
		<div class="flex items-center gap-2">
			{#if connected}
				<Button variant="outline" class="rounded-full" onclick={load} disabled={loading}>
					<RefreshCwIcon class="size-4 {loading ? 'animate-spin' : ''}" /> Refresh
				</Button>
			{/if}
			<Button class="rounded-full" href="/dashboard/templates/new">
				<PlusIcon class="size-4" /> Create template
			</Button>
		</div>
	</div>

	{#if error}
		<p class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
	{/if}

	{#if !connected && !loaded}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">Google Drive session expired</p>
			<p class="text-muted-foreground mt-1 text-sm">Reconnect to load your templates.</p>
			<Button class="mt-4 rounded-full" onclick={reconnect}>Reconnect Google Drive</Button>
		</div>
	{:else if loaded && templates.length === 0}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">No templates yet</p>
			<p class="text-muted-foreground mt-1 text-sm">Create your first template to see it here.</p>
		</div>
	{:else if !loaded && loading}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading templates">
			{#each Array(6) as _, i (i)}
				<div class="bg-background overflow-hidden rounded-2xl border">
					<div class="bg-muted h-72 animate-pulse"></div>
					<div class="space-y-2.5 p-4">
						<div class="bg-muted h-4 w-2/3 animate-pulse rounded"></div>
						<div class="bg-muted h-3 w-full animate-pulse rounded"></div>
						<div class="bg-muted h-3 w-1/2 animate-pulse rounded"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
			{#each templates as t (t.id)}
				<div class="bg-background group relative overflow-hidden rounded-2xl border transition-shadow hover:shadow-md">
					<a href="/dashboard/templates/{t.id}" class="absolute inset-0 z-10" aria-label="Open {t.name}"></a>
					<div class="bg-muted/40 relative h-72 overflow-hidden border-b" bind:clientWidth={widths[t.id]} use:lazy={t}>
						{#if html[t.id]}
							<iframe
								title="Preview of {t.name}"
								sandbox=""
								srcdoc={html[t.id]}
								tabindex="-1"
								class="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white"
								style="width:{VIEW_W}px;height:{Math.ceil(288 / Math.max((widths[t.id] || VIEW_W) / VIEW_W, 0.1))}px;transform:scale({(widths[t.id] || VIEW_W) / VIEW_W});"
							></iframe>
							<div class="from-background/60 pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t to-transparent"></div>
						{:else if t.fileId}
							<div class="bg-muted h-full w-full animate-pulse"></div>
						{:else}
							<div class="text-muted-foreground grid h-full place-items-center">
								<FileTextIcon class="size-10 opacity-50" />
							</div>
						{/if}
					</div>
					<div class="flex items-start justify-between gap-2 p-4">
						<div class="min-w-0">
							<p class="truncate text-sm font-medium">{t.name}</p>
							<p class="text-muted-foreground mt-0.5 line-clamp-1 text-xs">{t.description || 'No description'}</p>
							<p class="text-muted-foreground mt-2 text-xs">{t.slug}/template.txt · Updated {ago(t.modifiedTime)}</p>
						</div>
						<Button variant="ghost" size="icon" class="relative z-20 -mt-1 -mr-2 size-8 shrink-0" href={t.folderLink} target="_blank" rel="noopener" aria-label="Open {t.name} in Drive">
							<ExternalLinkIcon class="size-4" />
						</Button>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>
