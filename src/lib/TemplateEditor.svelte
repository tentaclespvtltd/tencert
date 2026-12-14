<script lang="ts">
	import CodeEditor from './CodeEditor.svelte';
	import { store } from './assets.svelte';
	import CodeIcon from '@lucide/svelte/icons/code-xml';
	import ColumnsIcon from '@lucide/svelte/icons/columns-2';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import ImageIcon from '@lucide/svelte/icons/image';
	import UploadIcon from '@lucide/svelte/icons/upload';

	let { value = $bindable('') }: { value?: string } = $props();

	const views = [
		{ id: 'code', label: 'Code', icon: CodeIcon },
		{ id: 'split', label: 'Split', icon: ColumnsIcon },
		{ id: 'preview', label: 'Preview', icon: EyeIcon }
	] as const;
	let view = $state<(typeof views)[number]['id']>('split');
	let pick = $state('');

	// sandbox="" blocks scripts; preview is static HTML only
	const srcdoc = $derived(
		value.trim()
			? value
			: '<p style="font:14px sans-serif;color:#888;padding:24px">Nothing to preview yet.</p>'
	);

	function insertAsset() {
		const a = store.items.find((x) => x.id === pick);
		if (!a) return;
		const tag = a.mimeType.startsWith('image/') ? `<img src="${a.directUrl}" alt="${a.name}" />` : a.directUrl;
		value = value ? `${value}\n${tag}` : tag;
		pick = '';
	}
	async function loadFile(list: FileList | null) {
		const f = list?.[0];
		if (f) value = await f.text();
	}
</script>

<div class="flex flex-col gap-3">
	<div class="flex flex-wrap items-center gap-2">
		<div class="bg-muted flex rounded-full p-0.5" role="group" aria-label="Editor view">
			{#each views as v}
				{@const Icon = v.icon}
				<button type="button" aria-pressed={view === v.id} onclick={() => (view = v.id)}
					class="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors {view === v.id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}">
					<Icon class="size-3.5" />{v.label}
				</button>
			{/each}
		</div>

		<div class="ml-auto flex items-center gap-2">
			<div class="flex items-center gap-1.5">
				<ImageIcon class="text-muted-foreground size-4" />
				<select bind:value={pick} onchange={insertAsset} aria-label="Insert asset" class="bg-background h-8 rounded-md border px-2 text-xs">
					<option value="">Insert asset…</option>
					{#each store.items as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
				</select>
			</div>
			<label class="hover:bg-muted flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors">
				<UploadIcon class="size-3.5" /> Import file
				<input type="file" accept=".html,.htm,.txt" class="sr-only" onchange={(e) => { loadFile(e.currentTarget.files); e.currentTarget.value = ''; }} />
			</label>
		</div>
	</div>

	<div class="grid h-[calc(100vh-22rem)] min-h-96 gap-3 {view === 'split' ? 'lg:grid-cols-2' : 'grid-cols-1'}">
		<div class={view === 'preview' ? 'hidden' : 'min-h-0'}>
			<CodeEditor bind:value class="h-full" />
		</div>
		{#if view !== 'code'}
			<iframe title="Template preview" sandbox="" {srcdoc} class="h-full w-full rounded-lg border bg-white"></iframe>
		{/if}
	</div>
</div>
