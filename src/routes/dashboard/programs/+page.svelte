<script lang="ts">
	import { onMount } from 'svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { Button } from '#lib/components/ui/button';
	import { auth } from '../../../lib/auth.svelte';
	import { connect, listPrograms, createProgram, listTemplates, getCachedTemplates, type Program, type DriveTemplate } from '../../../lib/drive';

	let programs = $state<Program[]>([]);
	let loading = $state(false);
	let loaded = $state(false);
	let error = $state('');

	let dialog: HTMLDialogElement | undefined = $state();
	let open = $state(false);
	let name = $state('');
	let description = $state('');
	let templates = $state<DriveTemplate[]>(getCachedTemplates() ?? []);
	let templateId = $state('');
	const templateName = (id: string) => templates.find((t) => t.id === id)?.name;
	let saving = $state(false);
	let formError = $state('');

	const connected = $derived(!!auth.accessToken);

	async function load() {
		loading = true;
		error = '';
		try {
			const [p, t] = await Promise.all([listPrograms(), listTemplates()]);
			programs = p;
			templates = t;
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
	function openDialog() {
		name = '';
		description = '';
		templateId = '';
		formError = '';
		open = true;
		dialog?.showModal();
		if (connected && !templates.length)
			listTemplates().then((t) => (templates = t)).catch((e) => (formError = e instanceof Error ? e.message : String(e)));
	}
	function closeDialog() {
		open = false;
		dialog?.close();
	}
	async function create() {
		saving = true;
		formError = '';
		try {
			await connect();
			const p = await createProgram(name, description, templateId);
			programs = [p, ...programs];
			loaded = true;
			closeDialog();
		} catch (e) {
			formError = e instanceof Error ? e.message : String(e);
		} finally {
			saving = false;
		}
	}
	onMount(() => {
		if (connected) void load();
	});
</script>

<section aria-labelledby="programs-h">
	<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 id="programs-h" class="text-base font-semibold tracking-tight">Programs</h2>
			<p class="text-muted-foreground mt-0.5 text-sm">
				{loaded ? `${programs.length} program${programs.length === 1 ? '' : 's'}` : 'From Google Drive'}
			</p>
		</div>
		<div class="flex items-center gap-2">
			{#if connected}
				<Button variant="outline" class="rounded-full" onclick={load} disabled={loading}>
					<RefreshCwIcon class="size-4 {loading ? 'animate-spin' : ''}" /> Refresh
				</Button>
			{/if}
			<Button class="rounded-full" onclick={openDialog}><PlusIcon class="size-4" /> Create program</Button>
		</div>
	</div>

	{#if error}
		<p class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
	{/if}

	{#if !connected && !loaded}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">Google Drive session expired</p>
			<p class="text-muted-foreground mt-1 text-sm">Reconnect to load your programs.</p>
			<Button class="mt-4 rounded-full" onclick={reconnect}>Reconnect Google Drive</Button>
		</div>
	{:else if !loaded && loading}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true">
			{#each Array(3) as _, i (i)}
				<div class="bg-background space-y-3 rounded-2xl border p-4">
					<div class="bg-muted size-10 animate-pulse rounded-xl"></div>
					<div class="bg-muted h-4 w-2/3 animate-pulse rounded"></div>
					<div class="bg-muted h-3 w-full animate-pulse rounded"></div>
				</div>
			{/each}
		</div>
	{:else if loaded && programs.length === 0}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">No programs yet</p>
			<p class="text-muted-foreground mt-1 text-sm">Create a program to start issuing certificates.</p>
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
			{#each programs as p (p.id)}
				<div class="bg-background group relative rounded-2xl border p-4 transition-shadow hover:shadow-md">
					<a href="/dashboard/programs/{p.id}" class="absolute inset-0 z-10 rounded-2xl" aria-label="Open {p.name}"></a>
					<div class="flex items-start justify-between gap-2">
						<span class="bg-muted text-muted-foreground grid size-10 place-items-center rounded-xl"><GraduationCapIcon class="size-5" /></span>
						<Button variant="ghost" size="icon" class="relative z-20 -mt-1 -mr-2 size-8" href={p.folderLink} target="_blank" rel="noopener" aria-label="Open {p.name} in Drive">
							<ExternalLinkIcon class="size-4" />
						</Button>
					</div>
					<p class="mt-3 truncate text-sm font-medium">{p.name}</p>
					<p class="text-muted-foreground mt-0.5 line-clamp-1 text-xs">{p.description || 'No description'}</p>
					<p class="text-muted-foreground mt-2 truncate text-xs">Template: {templateName(p.templateId) ?? (p.templateId ? 'Unknown' : 'Not set')}</p>
					<p class="text-muted-foreground mt-1 text-xs">{p.certificates} certificate{p.certificates === 1 ? '' : 's'} · Created {new Date(p.createdTime).toLocaleDateString()}</p>
				</div>
			{/each}
		</div>
	{/if}
</section>

<dialog bind:this={dialog} onclose={() => (open = false)} class="bg-background text-foreground m-auto w-[min(28rem,92vw)] rounded-2xl border p-0 shadow-xl backdrop:bg-black/50">
	{#if open}
		<form onsubmit={(e) => { e.preventDefault(); create(); }} class="p-5">
			<h3 class="font-semibold">Create program</h3>
			<p class="text-muted-foreground mb-4 text-sm">A folder with this name is created in Google Drive.</p>
			<label class="mb-1 block text-sm font-medium" for="p-name">Name</label>
			<!-- svelte-ignore a11y_autofocus -->
			<input id="p-name" autofocus bind:value={name} placeholder="e.g. Summer Internship 2026" class="bg-background focus-visible:ring-ring/40 h-10 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-[3px]" />
			<label class="mt-4 mb-1 block text-sm font-medium" for="p-desc">Description</label>
			<textarea id="p-desc" bind:value={description} rows="3" placeholder="Optional" class="bg-background focus-visible:ring-ring/40 w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"></textarea>
			<label class="mt-4 mb-1 block text-sm font-medium" for="p-tpl">Template</label>
			<select id="p-tpl" bind:value={templateId} class="bg-background h-10 w-full rounded-lg border px-2 text-sm">
				<option value="">{templates.length ? 'Select a template…' : 'No templates yet'}</option>
				{#each templates as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
			</select>
			<p class="text-muted-foreground mt-1 text-xs">Every certificate in this program uses this template.</p>
			{#if formError}<p class="mt-3 text-sm text-red-600" role="alert">{formError}</p>{/if}
			<div class="mt-5 flex justify-end gap-2">
				<Button type="button" variant="outline" onclick={closeDialog} disabled={saving}>Cancel</Button>
				<Button type="submit" disabled={saving || !name.trim() || !templateId}>{saving ? 'Creating…' : 'Create'}</Button>
			</div>
		</form>
	{/if}
</dialog>
