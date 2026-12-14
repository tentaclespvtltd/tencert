<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button';
	import { auth } from '../../../../../lib/auth.svelte';
	import { connect, getProgram, getTemplate, createCertificate, type Program, type DriveTemplate } from '../../../../../lib/drive';
	import UploadIcon from '@lucide/svelte/icons/upload';
	import LinkIcon from '@lucide/svelte/icons/link-2';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';

	const steps = [
		{ title: 'Upload CSV', icon: UploadIcon },
		{ title: 'Map fields', icon: LinkIcon },
		{ title: 'Preview & create', icon: EyeIcon }
	];
	const FIXED = '__fixed__';
	const RE = /\{\{\s*([\w.-]+)\s*\}\}/g;

	let program = $state<Program | null>(null);
	let tpl = $state<(DriveTemplate & { html: string }) | null>(null);
	let loading = $state(true);
	let error = $state('');
	let step = $state(0);

	let fileName = $state('');
	let headers = $state<string[]>([]);
	let rows = $state<Record<string, string>[]>([]);
	let map = $state<Record<string, string>>({});
	let fixed = $state<Record<string, string>>({});
	let current = $state(0);
	let dragging = $state(false);
	let promptCopied = $state(false);

	let creating = $state(false);
	let done = $state(0);
	let failed = $state<string[]>([]);

	const connected = $derived(!!auth.accessToken);
	const placeholders = $derived(tpl ? [...new Set([...tpl.html.matchAll(RE)].map((m) => m[1]))] : []);
	const mapped = $derived(placeholders.every((p) => map[p] && (map[p] !== FIXED || fixed[p]?.trim())));
	const valid = $derived([rows.length > 0, mapped, rows.length > 0][step]);

	function valueOf(row: Record<string, string>, p: string) {
		const src = map[p];
		return !src ? '' : src === FIXED ? (fixed[p] ?? '').trim() : (row[src] ?? '').trim();
	}
	const dataOf = (row: Record<string, string>) => Object.fromEntries(placeholders.map((p) => [p, valueOf(row, p)]));
	const incomplete = $derived(rows.filter((r) => placeholders.some((p) => !valueOf(r, p))).length);

	const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	const render = (row: Record<string, string>) =>
		(tpl?.html ?? '').replace(RE, (_, p: string) => esc(valueOf(row, p)));

	async function load() {
		loading = !program;
		error = '';
		try {
			const id = page.params.id!;
			program = await getProgram(id);
			if (!program.templateId) {
				error = 'Select a template for this program first.';
				return;
			}
			tpl = await getTemplate(program.templateId);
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
	onMount(() => {
		if (connected) void load();
		else loading = false;
	});

	// ---- CSV ----
	function parseCsv(text: string): string[][] {
		const out: string[][] = [];
		let row: string[] = [];
		let cell = '';
		let q = false;
		text = text.replace(/^﻿/, '');
		for (let i = 0; i < text.length; i++) {
			const c = text[i];
			if (q) {
				if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
				else if (c === '"') q = false;
				else cell += c;
			} else if (c === '"') q = true;
			else if (c === ',') { row.push(cell); cell = ''; }
			else if (c === '\n' || c === '\r') {
				if (c === '\r' && text[i + 1] === '\n') i++;
				row.push(cell); cell = '';
				out.push(row); row = [];
			} else cell += c;
		}
		if (cell !== '' || row.length) { row.push(cell); out.push(row); }
		return out.filter((r) => r.some((v) => v.trim() !== ''));
	}
	const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

	let pasted = $state('');
	async function onFile(file: File | undefined) {
		if (!file) return;
		applyCsv(await file.text(), file.name);
	}
	function applyCsv(text: string, name: string) {
		error = '';
		const data = parseCsv(text);
		if (data.length < 2) {
			error = 'The CSV needs a header row and at least one data row.';
			return;
		}
		headers = data[0].map((h) => h.trim());
		rows = data.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()])));
		fileName = name;
		current = 0;
		map = {};
		fixed = {};
		for (const p of placeholders) {
			const h = headers.find((x) => norm(x) === norm(p));
			if (h) map[p] = h;
		}
	}

	const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
	function downloadCsvTemplate() {
		const csv = [placeholders, placeholders.map((f) => `Example ${f}`)].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
		const a = document.createElement('a');
		a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
		a.download = `${tpl?.slug ?? 'certificates'}-template.csv`;
		a.click();
		URL.revokeObjectURL(a.href);
	}
	async function copyPrompt() {
		const text = `I am generating certificates for the program "${program?.name}" using a template called "${tpl?.name}".
Create a CSV file with this exact header row (same names, same order):
${placeholders.join(',')}

Then add 10 rows of realistic sample data, one certificate per row. Rules:
- Output only the CSV inside a single code block, no commentary.
- Wrap any value that contains a comma or a quote in double quotes.
- Dates as DD-MM-YYYY. Names in Title Case.
- Do not add or remove columns.`;
		await navigator.clipboard.writeText(text);
		promptCopied = true;
		setTimeout(() => (promptCopied = false), 1500);
	}

	async function createAll() {
		if (!program || !tpl) return;
		creating = true;
		done = 0;
		failed = [];
		error = '';
		try {
			await connect();
			const queue = rows.map((r, i) => ({ i, data: dataOf(r) }));
			const worker = async () => {
				for (let job = queue.shift(); job; job = queue.shift()) {
					try {
						await createCertificate(program!, tpl!, job.data);
					} catch {
						failed = [...failed, `Row ${job.i + 1}`];
					}
					done++;
				}
			};
			await Promise.all([worker(), worker(), worker(), worker()]);
			if (!failed.length) await goto(`/dashboard/programs/${program.id}`);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			creating = false;
		}
	}
</script>

<div class="mb-4 min-w-0">
	<h2 class="truncate text-base font-semibold tracking-tight">Bulk add using CSV</h2>
	<p class="text-muted-foreground mt-0.5 text-sm">{program ? `${program.name} · ${tpl?.name ?? ''}` : 'Loading…'}</p>
</div>

{#if !connected && !tpl}
	<div class="rounded-2xl border border-dashed p-10 text-center">
		<p class="text-sm font-medium">Google Drive session expired</p>
		<Button class="mt-4 rounded-full" onclick={reconnect}>Reconnect Google Drive</Button>
	</div>
{:else if loading}
	<div class="grid gap-6 lg:grid-cols-[260px_1fr]" aria-busy="true">
		<div class="space-y-2">{#each Array(3) as _, i (i)}<div class="bg-muted h-13 animate-pulse rounded-full"></div>{/each}</div>
		<div class="bg-muted h-96 animate-pulse rounded-2xl"></div>
	</div>
{:else if !tpl}
	<p class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error || 'Template not found.'}</p>
{:else}
	<div class="grid gap-6 lg:grid-cols-[260px_1fr]">
		<ol class="flex gap-2 lg:flex-col" aria-label="Steps">
			{#each steps as s, i}
				{@const Icon = s.icon}
				<li class="flex-1 lg:flex-none">
					<button
						type="button"
						disabled={i > step || creating}
						onclick={() => (step = i)}
						aria-current={i === step ? 'step' : undefined}
						class="flex w-full items-center gap-3 rounded-full p-2 pr-4 text-left transition-colors disabled:cursor-not-allowed {i === step
							? 'bg-primary text-primary-foreground'
							: i < step
								? 'hover:bg-muted'
								: 'text-muted-foreground opacity-60'}"
					>
						<span class="grid size-9 shrink-0 place-items-center rounded-full {i === step ? 'bg-white/20' : 'bg-muted'}">
							{#if i < step}<CheckIcon class="size-4" />{:else}<Icon class="size-4" />{/if}
						</span>
						<span class="hidden min-w-0 sm:block">
							<span class="block text-sm font-medium">{s.title}</span>
							<span class="block text-[10px] tracking-wide uppercase opacity-70">Step {i + 1}</span>
						</span>
					</button>
				</li>
			{/each}
		</ol>

		<div class="bg-background min-w-0 rounded-2xl border">
			<div class="min-h-80 p-6">
				{#if step === 0}
					<h3 class="font-semibold">Upload CSV</h3>
					<p class="text-muted-foreground mb-5 text-sm">One row per certificate. The first row must be column names.</p>
					<div class="grid gap-5 lg:grid-cols-[1fr_300px]">
						<div class="h-72 overflow-hidden rounded-xl border">
							<iframe title="Template {tpl.name}" sandbox="" srcdoc={tpl.html} class="h-full w-full border-0 bg-white"></iframe>
						</div>
						<div class="space-y-4">
							<div>
								<p class="text-sm font-medium">CSV columns</p>
								<div class="mt-2 flex flex-wrap gap-1.5">
									{#each placeholders as f}<code class="bg-muted rounded px-1.5 py-0.5 text-xs">{f}</code>{:else}<span class="text-muted-foreground text-xs">No {'{{placeholders}}'} in this template.</span>{/each}
								</div>
							</div>
							<div class="grid gap-2">
								<Button variant="outline" class="justify-start" onclick={downloadCsvTemplate} disabled={!placeholders.length}><DownloadIcon class="size-4" /> Download CSV template</Button>
								<Button variant="outline" class="justify-start" onclick={copyPrompt} disabled={!placeholders.length}>
									{#if promptCopied}<CheckIcon class="size-4" /> Prompt copied{:else}<SparklesIcon class="size-4" /> Copy AI prompt{/if}
								</Button>
							</div>
						</div>
					</div>
					<label
						for="csv"
						ondragover={(e) => { e.preventDefault(); dragging = true; }}
						ondragleave={() => (dragging = false)}
						ondrop={(e) => { e.preventDefault(); dragging = false; onFile(e.dataTransfer?.files[0]); }}
						class="mt-5 grid cursor-pointer place-items-center rounded-2xl border border-dashed p-8 text-center transition-colors {dragging ? 'bg-muted' : 'hover:bg-muted/50'}"
					>
						<UploadIcon class="text-muted-foreground mb-2 size-6" />
						<span class="text-sm font-medium">{fileName || 'Choose a CSV file or drop it here'}</span>
						{#if rows.length}<span class="text-muted-foreground mt-1 text-xs">{rows.length} rows · {headers.length} columns</span>{/if}
					</label>
					<input id="csv" type="file" accept=".csv,text/csv" class="sr-only" onchange={(e) => { onFile(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
					<div class="mt-4">
						<label for="paste" class="text-sm font-medium">Or paste CSV</label>
						<textarea
							id="paste"
							bind:value={pasted}
							rows="5"
							spellcheck="false"
							placeholder={'recipientName,role\nJane Doe,Designer'}
							class="bg-background mt-1.5 w-full resize-y rounded-lg border p-3 font-mono text-xs outline-none"
							onpaste={(e) => {
								const t = e.clipboardData?.getData('text');
								if (t) { e.preventDefault(); pasted = t; applyCsv(t, 'Pasted CSV'); }
							}}
						></textarea>
						<Button variant="outline" size="sm" class="mt-2" disabled={!pasted.trim()} onclick={() => applyCsv(pasted, 'Pasted CSV')}>Use pasted CSV</Button>
					</div>
					{#if error}<p class="mt-3 text-sm text-red-600" role="alert">{error}</p>{/if}
					{#if rows.length}
						<div class="mt-4 overflow-auto rounded-xl border">
							<table class="w-full text-left text-xs">
								<thead class="bg-muted/50"><tr>{#each headers as h}<th class="px-3 py-2 font-medium whitespace-nowrap">{h}</th>{/each}</tr></thead>
								<tbody>
									{#each rows.slice(0, 5) as r}
										<tr class="border-t">{#each headers as h}<td class="px-3 py-2 whitespace-nowrap">{r[h]}</td>{/each}</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if rows.length > 5}<p class="text-muted-foreground mt-2 text-xs">Showing first 5 of {rows.length} rows.</p>{/if}
					{/if}
				{:else if step === 1}
					<h3 class="font-semibold">Map fields</h3>
					<p class="text-muted-foreground mb-5 text-sm">Choose which CSV column fills each placeholder in the template.</p>
					<div class="space-y-3">
						{#each placeholders as p (p)}
							<div class="grid items-center gap-2 sm:grid-cols-[200px_1fr_1fr]">
								<code class="bg-muted w-fit rounded px-2 py-1 text-xs">{`{{${p}}}`}</code>
								<select aria-label="Column for {p}" bind:value={map[p]} class="bg-background h-9 rounded-lg border px-2 text-sm">
									<option value={undefined}>Select column…</option>
									{#each headers as h}<option value={h}>{h}</option>{/each}
									<option value={FIXED}>Same text for all…</option>
								</select>
								{#if map[p] === FIXED}
									<input aria-label="Text for {p}" bind:value={fixed[p]} placeholder="Text" class="bg-background h-9 rounded-lg border px-3 text-sm outline-none" />
								{:else if map[p] && rows[0]}
									<span class="text-muted-foreground truncate text-xs">e.g. {rows[0][map[p]]}</span>
								{/if}
							</div>
						{/each}
					</div>
				{:else}
					<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
						<div>
							<h3 class="font-semibold">Preview & create</h3>
							<p class="text-muted-foreground text-sm">{rows.length} certificate{rows.length === 1 ? '' : 's'} will be saved to “{program?.name}”.</p>
						</div>
						<div class="flex items-center gap-1">
							<Button variant="outline" size="icon" class="size-8" disabled={current === 0} onclick={() => current--} aria-label="Previous"><ChevronLeftIcon class="size-4" /></Button>
							<span class="px-2 text-sm tabular-nums">{current + 1} / {rows.length}</span>
							<Button variant="outline" size="icon" class="size-8" disabled={current >= rows.length - 1} onclick={() => current++} aria-label="Next"><ChevronRightIcon class="size-4" /></Button>
						</div>
					</div>
					{#if incomplete}
						<p class="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">{incomplete} row{incomplete === 1 ? ' has' : 's have'} empty fields. They will still be created.</p>
					{/if}
					<div class="h-[calc(100vh-26rem)] min-h-80 overflow-hidden rounded-xl border">
						<iframe title="Certificate {current + 1}" sandbox="" srcdoc={render(rows[current])} class="h-full w-full border-0 bg-white"></iframe>
					</div>
					{#if creating}
						<div class="mt-4">
							<div class="bg-muted h-2 overflow-hidden rounded-full"><div class="bg-primary h-full transition-all" style="width:{(done / rows.length) * 100}%"></div></div>
							<p class="text-muted-foreground mt-1 text-xs">Creating {done} / {rows.length}…</p>
						</div>
					{/if}
					{#if failed.length}<p class="mt-3 text-sm text-red-600" role="alert">{failed.length} failed ({failed.join(', ')}). Created {done - failed.length}; fix the issue and retry only if needed — already created certificates are not removed.</p>{/if}
					{#if error}<p class="mt-3 text-sm text-red-600" role="alert">{error}</p>{/if}
				{/if}
			</div>

			<div class="flex justify-between border-t p-4">
				<Button variant="outline" disabled={step === 0 || creating} onclick={() => step--}>Previous</Button>
				{#if step < 2}
					<Button disabled={!valid} onclick={() => step++}>Next</Button>
				{:else}
					<Button disabled={!valid || creating} onclick={createAll}>{creating ? 'Creating…' : `Create ${rows.length} certificate${rows.length === 1 ? '' : 's'}`}</Button>
				{/if}
			</div>
		</div>
	</div>
{/if}
