<script lang="ts">
	import { addAssets, store } from './assets.svelte';
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';

	type Node = [string, Record<string, string | number>][];
	let { open = $bindable(false) }: { open: boolean } = $props();

	let dialog: HTMLDialogElement;
	let all = $state<{ name: string; node: Node }[]>([]);
	let loading = $state(false);
	let query = $state('');
	let selected = $state<{ name: string; node: Node } | null>(null);
	let step = $state<1 | 2>(1);
	let color = $state('#ffffff');
	let bg = $state('#2563eb');
	let shape = $state<'none' | 'circle' | 'squircle' | 'square'>('squircle');
	let strokeWidth = $state(2);
	let iconSize = $state(55); // % of the canvas
	let fileName = $state('');
	const shapes = [
		{ id: 'none', label: 'None' },
		{ id: 'circle', label: 'Circle' },
		{ id: 'squircle', label: 'Rounded' },
		{ id: 'square', label: 'Square' }
	] as const;

	const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
	const LIMIT = 150;
	const matches = $derived(all.filter((i) => i.name.includes(query.trim().toLowerCase())));
	const shown = $derived(matches.slice(0, LIMIT));

	async function load() {
		if (all.length) return;
		loading = true;
		const { icons } = (await import('lucide')) as { icons: Record<string, Node> };
		const seen = new Set<Node>(); // aliases share the same node
		all = Object.entries(icons)
			.filter(([, node]) => !seen.has(node) && seen.add(node))
			.map(([k, node]) => ({ name: kebab(k), node }))
			.sort((a, b) => a.name.localeCompare(b.name));
		loading = false;
	}

	$effect(() => {
		if (open && !dialog.open) {
			step = 1;
			selected = null;
			dialog.showModal();
			load();
		} else if (!open && dialog.open) dialog.close();
	});

	function select(i: { name: string; node: Node }) {
		selected = i;
		fileName = i.name;
		step = 2;
	}

	const attrStr = (a: Record<string, string | number>) =>
		Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ');

	const C = 128; // canvas units
	const shapeSvg = $derived(
		shape === 'circle'
			? `<circle cx="64" cy="64" r="64" fill="${bg}"/>`
			: shape === 'squircle'
				? `<rect width="128" height="128" rx="32" fill="${bg}"/>`
				: shape === 'square'
					? `<rect width="128" height="128" fill="${bg}"/>`
					: ''
	);
	const scale = $derived((C * iconSize) / 100 / 24);
	const offset = $derived((C - 24 * scale) / 2);
	const iconSvg = $derived(
		selected
			? `<g transform="translate(${offset} ${offset}) scale(${scale})" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${selected.node.map(([tag, a]) => `<${tag} ${attrStr(a)}/>`).join('')}</g>`
			: ''
	);
	const toSvg = () =>
		`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128">${shapeSvg}${iconSvg}</svg>`;

	async function upload() {
		if (!selected) return;
		const name = (fileName.trim() || selected.name).replace(/\.svg$/i, '') + '.svg';
		const file = new File([toSvg()], name, { type: 'image/svg+xml' });
		await addAssets([file]);
		if (!store.error) {
			open = false;
		}
	}
</script>

<dialog bind:this={dialog} onclose={() => (open = false)} class="bg-background text-foreground m-auto h-[min(40rem,90vh)] w-[min(52rem,95vw)] rounded-2xl border p-0 shadow-xl backdrop:bg-black/50">
	<div class="flex h-full flex-col">
		<div class="flex items-center justify-between border-b px-5 py-4">
			<h3 class="font-semibold">Add Lucide icon <span class="text-muted-foreground ml-2 text-xs font-normal">Step {step} of 2 · {step === 1 ? 'Choose icon' : 'Customise'}</span></h3>
			<button type="button" aria-label="Close" onclick={() => (open = false)} class="text-muted-foreground hover:text-foreground"><XIcon class="size-5" /></button>
		</div>

		{#if step === 1}
			<div class="flex min-h-0 flex-1 flex-col p-4">
				<div class="relative mb-3">
					<SearchIcon class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<!-- svelte-ignore a11y_autofocus -->
					<input autofocus type="search" bind:value={query} placeholder="Search {all.length || ''} icons" aria-label="Search icons" class="bg-background focus-visible:ring-ring/40 h-9 w-full rounded-full border pr-3 pl-9 text-sm outline-none focus-visible:ring-[3px]" />
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto">
					{#if loading}
						<p class="text-muted-foreground p-6 text-center text-sm">Loading icons…</p>
					{:else}
						<div class="grid grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] gap-1.5">
							{#each shown as i (i.name)}
								<button type="button" onclick={() => select(i)} title={i.name} class="hover:bg-muted flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border border-transparent p-1 transition-colors">
									<svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
										{#each i.node as [tag, a]}<svelte:element this={tag} {...a} />{/each}
									</svg>
									<span class="text-muted-foreground w-full truncate text-center text-[10px]">{i.name}</span>
								</button>
							{:else}
								<p class="text-muted-foreground col-span-full p-6 text-center text-sm">No icons match “{query}”.</p>
							{/each}
						</div>
						{#if matches.length > LIMIT}<p class="text-muted-foreground py-3 text-center text-xs">Showing {LIMIT} of {matches.length}. Refine your search.</p>{/if}
					{/if}
				</div>
			</div>
		{:else if selected}
			<div class="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-2">
				<div class="bg-muted/40 grid min-h-64 place-items-center p-6">
					<!-- checkerboard hints at transparency when shape is None -->
					<div class="w-full max-w-72 rounded-xl" style="background:repeating-conic-gradient(#8881 0% 25%, transparent 0% 50%) 50% / 16px 16px">
						<svg viewBox="0 0 128 128" class="w-full" role="img" aria-label="Preview of {fileName}">{@html shapeSvg}{@html iconSvg}</svg>
					</div>
				</div>
				<div class="flex flex-col gap-4 p-5">
					<div>
						<p class="mb-1.5 text-sm font-medium">Shape</p>
						<div class="bg-muted flex rounded-full p-0.5" role="group" aria-label="Shape">
							{#each shapes as sh}
								<button type="button" aria-pressed={shape === sh.id} onclick={() => (shape = sh.id)} class="flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors {shape === sh.id ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}">{sh.label}</button>
							{/each}
						</div>
					</div>
					<div class="grid grid-cols-2 gap-4">
						<label class="text-sm font-medium">Background
							<input type="color" bind:value={bg} disabled={shape === 'none'} class="mt-1 block h-9 w-full cursor-pointer rounded border disabled:opacity-40" />
						</label>
						<label class="text-sm font-medium">Icon color
							<input type="color" bind:value={color} class="mt-1 block h-9 w-full cursor-pointer rounded border" />
						</label>
					</div>
					<label class="text-sm font-medium">Icon size: {iconSize}%
						<input type="range" min="20" max="90" step="5" bind:value={iconSize} class="mt-1 w-full" />
					</label>
					<label class="text-sm font-medium">Stroke width: {strokeWidth}
						<input type="range" min="0.5" max="3" step="0.25" bind:value={strokeWidth} class="mt-1 w-full" />
					</label>
					<label class="text-sm font-medium">File name
						<input bind:value={fileName} class="bg-background mt-1 h-9 w-full rounded-md border px-2 text-sm font-normal" />
					</label>
					{#if store.error}<p class="text-xs text-red-600" role="alert">{store.error}</p>{/if}
				</div>
			</div>
			<div class="flex justify-between border-t p-4">
				<button type="button" onclick={() => (step = 1)} class="hover:bg-muted h-9 rounded-full border px-4 text-sm font-medium">Back</button>
				<button type="button" disabled={store.busy} onclick={upload} class="bg-primary text-primary-foreground h-9 rounded-full px-5 text-sm font-medium disabled:opacity-50">
					{store.busy ? 'Uploading…' : 'Upload as SVG'}
				</button>
			</div>
		{/if}
	</div>
</dialog>
