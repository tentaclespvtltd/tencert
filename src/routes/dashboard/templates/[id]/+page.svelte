<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button';
	import { auth } from '../../../../lib/auth.svelte';
	import TemplateEditor from '../../../../lib/TemplateEditor.svelte';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { connect, getTemplate, getCachedTemplate, uploadTemplate, type DriveTemplate } from '../../../../lib/drive';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import CheckIcon from '@lucide/svelte/icons/check';

	let t = $state<(DriveTemplate & { html: string }) | null>(null);
	let loading = $state(true);
	let error = $state('');
	let view = $state<'preview' | 'code'>('preview');
	let copied = $state(false);
	let editing = $state(false);
	let saving = $state(false);
	let draftHtml = $state('');
	let draftDesc = $state('');

	function startEdit() {
		if (!t) return;
		draftHtml = t.html;
		draftDesc = t.description;
		error = '';
		editing = true;
	}
	async function save() {
		if (!t) return;
		saving = true;
		error = '';
		try {
			await connect();
			await uploadTemplate(t.name, draftHtml, draftDesc.trim());
			t = { ...t, html: draftHtml, description: draftDesc.trim(), modifiedTime: new Date().toISOString() };
			editing = false;
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			saving = false;
		}
	}

	const connected = $derived(!!auth.accessToken);

	async function load() {
		loading = !t;
		error = '';
		try {
			t = await getTemplate(page.params.id!);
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
	async function copy() {
		if (!t) return;
		await navigator.clipboard.writeText(t.html);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
	onMount(() => {
		const cached = getCachedTemplate(page.params.id!);
		if (cached) t = cached; // instant paint from cache, refreshed below
		if (connected) void load();
		else loading = false;
	});
</script>

<section>
	{#if !connected && !t}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">Google Drive session expired</p>
			<Button class="mt-4 rounded-full" onclick={reconnect}>Reconnect Google Drive</Button>
		</div>
	{:else if loading && !t}
		<div class="space-y-3" aria-busy="true">
			<div class="bg-muted h-6 w-1/4 animate-pulse rounded"></div>
			<div class="bg-muted h-4 w-1/3 animate-pulse rounded"></div>
			<div class="bg-muted mt-4 h-[calc(100vh-14rem)] animate-pulse rounded-2xl"></div>
		</div>
	{:else if error && !t}
		<p class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
	{:else if t}
		{#if error}<p class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
		<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
			<div class="min-w-0">
				<h2 class="truncate text-base font-semibold tracking-tight">{t.name}</h2>
				{#if editing}
					<input bind:value={draftDesc} placeholder="Description" aria-label="Description" class="bg-background mt-1 h-8 w-80 max-w-full rounded-md border px-2 text-sm outline-none" />
				{:else}
					<p class="text-muted-foreground mt-0.5 text-sm">{t.description || 'No description'} · {t.slug}/template.txt</p>
				{/if}
			</div>
			<div class="flex items-center gap-2">
				{#if editing}
					<Button variant="outline" class="rounded-full" disabled={saving} onclick={() => (editing = false)}>Cancel</Button>
					<Button class="rounded-full" disabled={saving || !draftHtml.trim()} onclick={save}>{saving ? 'Saving…' : 'Save to Drive'}</Button>
				{:else}
				<Button class="rounded-full" onclick={startEdit}><PencilIcon class="size-4" /> Edit</Button>
				<div class="flex rounded-full border p-0.5" role="group" aria-label="View">
					{#each ['preview', 'code'] as v (v)}
						<button type="button" onclick={() => (view = v as 'preview' | 'code')} aria-pressed={view === v}
							class="rounded-full px-3 py-1 text-sm capitalize {view === v ? 'bg-foreground text-background' : 'text-muted-foreground'}">{v}</button>
					{/each}
				</div>
				<Button variant="outline" class="rounded-full" onclick={copy}>
					{#if copied}<CheckIcon class="size-4" /> Copied{:else}<CopyIcon class="size-4" /> Copy HTML{/if}
				</Button>
				<Button variant="outline" class="rounded-full" href={t.folderLink} target="_blank" rel="noopener">
					<ExternalLinkIcon class="size-4" /> Open in Drive
				</Button>
				{/if}
			</div>
		</div>

		{#if editing}
			<TemplateEditor bind:value={draftHtml} />
		{:else}
		<div class="h-[calc(100vh-14rem)] overflow-hidden rounded-2xl border">
			{#if !t.html}
				<p class="text-muted-foreground grid h-full place-items-center text-sm">This template has no template.txt yet.</p>
			{:else if view === 'preview'}
				<iframe title="Preview of {t.name}" sandbox="" srcdoc={t.html} class="h-full w-full border-0 bg-white"></iframe>
			{:else}
				<pre class="bg-muted/30 h-full overflow-auto p-4 text-xs leading-relaxed"><code>{t.html}</code></pre>
			{/if}
		</div>
		{/if}
	{/if}
</section>

