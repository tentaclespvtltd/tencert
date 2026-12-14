<script lang="ts">
	import { store, addAssets, renameAsset, deleteAsset, connectDrive } from '../../../lib/assets.svelte';
	import { Button } from '#lib/components/ui/button';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import CheckIcon from '@lucide/svelte/icons/check';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import FileIcon from '@lucide/svelte/icons/file';

	import { onMount } from 'svelte';
	import { loadIfConnected } from '../../../lib/assets.svelte';
	onMount(() => void loadIfConnected());

	import IconPicker from '../../../lib/IconPicker.svelte';
	import ShapesIcon from '@lucide/svelte/icons/shapes';
	let pickerOpen = $state(false);

	let imgState = $state<Record<string, 'ok' | 'err'>>({});
	let copied = $state('');
	let editing = $state('');
	let draft = $state('');
	let fileInput: HTMLInputElement;

	const showSkeleton = $derived(store.busy && store.items.length === 0 && store.connected);

	const size = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);

	async function copy(id: string, text: string) {
		await navigator.clipboard.writeText(text);
		copied = id;
		setTimeout(() => copied === id && (copied = ''), 1500);
	}
	function startEdit(id: string, name: string) {
		editing = id;
		draft = name;
	}
	function commit() {
		if (editing) renameAsset(editing, draft);
		editing = '';
	}
</script>

<section aria-labelledby="assets-h">
	<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 id="assets-h" class="text-base font-semibold tracking-tight">Assets</h2>
			<p class="text-muted-foreground mt-0.5 text-sm">{store.items.length} files · stored in Google Drive</p>
		</div>
		{#if store.connected}
			<div class="flex items-center gap-2">
			<Button variant="outline" class="rounded-full" onclick={() => (pickerOpen = true)}>
				<ShapesIcon class="size-4" /> Add icon
			</Button>
			<Button class="rounded-full" disabled={store.busy} onclick={() => fileInput.click()}>
				<UploadIcon class="size-4" /> {store.busy ? 'Working…' : 'Upload files'}
			</Button>
			</div>
		{:else}
			<Button class="rounded-full" disabled={store.busy} onclick={connectDrive}>Reconnect Google Drive</Button>
		{/if}
		<input bind:this={fileInput} type="file" multiple class="sr-only" onchange={(e) => { if (e.currentTarget.files) addAssets(e.currentTarget.files); e.currentTarget.value = ''; }} />
	</div>

	{#if store.error}<p class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-600" role="alert">{store.error}</p>{/if}

	<div class="bg-background grid grid-cols-1 gap-px overflow-hidden rounded-2xl border sm:grid-cols-2 xl:grid-cols-3" aria-busy={showSkeleton}>
		{#if showSkeleton}
			{#each Array(6) as _, i (i)}
				<div class="bg-background flex flex-col gap-3 p-4">
					<div class="bg-muted h-32 animate-pulse rounded-xl"></div>
					<div class="space-y-2">
						<div class="bg-muted h-4 w-1/2 animate-pulse rounded"></div>
						<div class="bg-muted h-3 w-1/3 animate-pulse rounded"></div>
					</div>
					<div class="flex items-center gap-2">
						<div class="bg-muted h-8 w-24 animate-pulse rounded-md"></div>
						<div class="bg-muted h-8 w-20 animate-pulse rounded-md"></div>
					</div>
				</div>
			{/each}
		{/if}
		{#each store.items as a (a.id)}
			<div class="bg-background flex flex-col gap-3 p-4">
				<div class="bg-muted/50 grid h-32 place-items-center overflow-hidden rounded-xl">
					{#if a.mimeType.startsWith('image/') && imgState[a.id] !== 'err'}
						{#if !imgState[a.id]}<div class="bg-muted col-start-1 row-start-1 h-full w-full animate-pulse"></div>{/if}
						<img src={a.directUrl} alt={a.name} class="col-start-1 row-start-1 max-h-full max-w-full object-contain {imgState[a.id] ? '' : 'opacity-0'}" onload={() => (imgState[a.id] = 'ok')} onerror={() => (imgState[a.id] = 'err')} />
					{:else}
						<FileIcon class="text-muted-foreground size-8" />
					{/if}
				</div>
				<div class="min-w-0">
					{#if editing === a.id}
						<!-- svelte-ignore a11y_autofocus -->
						<input autofocus bind:value={draft} onblur={commit} onkeydown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') editing = ''; }} aria-label="File name" class="bg-background h-8 w-full rounded-md border px-2 text-sm outline-none" />
					{:else}
						<p class="truncate text-sm font-medium">{a.name}</p>
					{/if}
					<p class="text-muted-foreground mt-0.5 text-xs">{size(a.size)} · {new Date(a.createdTime).toLocaleDateString()}</p>
				</div>
				<div class="flex items-center gap-1">
					<Button variant="outline" size="sm" onclick={() => copy(a.id, a.link)}>
						{#if copied === a.id}<CheckIcon class="size-4" /> Copied{:else}<CopyIcon class="size-4" /> Drive link{/if}
					</Button>
					<Button variant="ghost" size="sm" class="mr-auto" onclick={() => copy(a.id, a.directUrl)}>Image URL</Button>
					<Button variant="ghost" size="icon" class="size-8" aria-label="Rename {a.name}" onclick={() => startEdit(a.id, a.name)}><PencilIcon class="size-4" /></Button>
					<Button variant="ghost" size="icon" class="size-8" aria-label="Delete {a.name}" onclick={() => deleteAsset(a.id)}><Trash2Icon class="size-4" /></Button>
				</div>
			</div>
		{:else}
			{#if !showSkeleton}<p class="text-muted-foreground col-span-full bg-background px-5 py-14 text-center text-sm">{store.connected ? 'No assets yet. Upload some files.' : 'Session expired. Reconnect Google Drive to see and upload assets.'}</p>{/if}
		{/each}
	</div>
</section>

<IconPicker bind:open={pickerOpen} />
