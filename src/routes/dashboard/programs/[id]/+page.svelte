<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button';
	import { auth } from '../../../../lib/auth.svelte';
	import { fillCertificate, verifyQrSvg, verifyUrl } from '../../../../lib/qr';
	import {
		connect, getProgram, getTemplate, listCertificates, readCertificate, listTemplates, setProgramTemplate,
		createCertificate, trashCertificate, type Program, type CertificateFile, type CertificateRecord, type DriveTemplate
	} from '../../../../lib/drive';
	import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import FileSpreadsheetIcon from '@lucide/svelte/icons/file-spreadsheet';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import CheckIcon from '@lucide/svelte/icons/check';
	import DownloadIcon from '@lucide/svelte/icons/download';

	let program = $state<Program | null>(null);
	let tpl = $state<(DriveTemplate & { html: string }) | null>(null);
	let templates = $state<DriveTemplate[]>([]); // only used if the program has no template yet
	let chosen = $state('');
	let files = $state<CertificateFile[]>([]);
	let records = $state<Record<string, CertificateRecord>>({});
	let loading = $state(true);
	let error = $state('');
	let copied = $state('');
	async function copyVerify(f: CertificateFile) {
		await copy('v' + f.fileId, `${location.origin}/verify/${f.fileId}`);
	}
	let confirming = $state('');
	let deleting = $state('');
	async function remove(f: CertificateFile) {
		deleting = f.fileId;
		error = '';
		try {
			await connect();
			await trashCertificate(f.fileId);
			files = files.filter((x) => x.fileId !== f.fileId);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			deleting = '';
			confirming = '';
		}
	}

	const connected = $derived(!!auth.accessToken);

	async function load() {
		loading = true;
		error = '';
		try {
			const id = page.params.id!;
			[program, files] = await Promise.all([getProgram(id), listCertificates(id)]);
			if (program.templateId) tpl = await getTemplate(program.templateId).catch(() => null);
			else templates = await listTemplates();
			for (const f of files)
				readCertificate(f.fileId, f.createdTime).then((r) => (records[f.fileId] = r)).catch(() => {});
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

	async function copy(key: string, text: string) {
		await navigator.clipboard.writeText(text);
		copied = key;
		setTimeout(() => copied === key && (copied = ''), 1500);
	}
	const summary = (r?: CertificateRecord) =>
		r ? Object.values(r.data).filter(Boolean).slice(0, 2).join(' · ') : '';

	// ---- bulk select + PDF download ----
	let selected = $state<Record<string, boolean>>({});
	const selectedFiles = $derived(files.filter((f) => selected[f.fileId]));
	const allSelected = $derived(files.length > 0 && selectedFiles.length === files.length);
	const toggleAll = () => (selected = allSelected ? {} : Object.fromEntries(files.map((f) => [f.fileId, true])));
	let exporting = $state(false);
	const PW = 794; // A4 @ 96dpi
	const PH = 1123;

	/** Renders every selected certificate as an A4 page and opens the browser's "Save as PDF" print dialog. */
	async function downloadPdf() {
		if (!selectedFiles.length) return;
		exporting = true;
		error = '';
		try {
			await connect();
			const tplCache = new Map<string, string>();
			const pages: string[] = [];
			for (const f of selectedFiles) {
				const r = records[f.fileId] ?? (await readCertificate(f.fileId, f.createdTime));
				let html = tplCache.get(r.template.id);
				if (html === undefined) {
					html = (tpl && tpl.id === r.template.id ? tpl : await getTemplate(r.template.id)).html;
					tplCache.set(r.template.id, html);
				}
				const filled = fillCertificate(html, r.data, await verifyQrSvg(verifyUrl(f.fileId)));
				const flat = '<style>html,body{background:#fff!important;margin:0!important;padding:0!important;min-height:0!important;overflow:hidden!important}</style>';
				const doc = /<\/head>/i.test(filled) ? filled.replace(/<\/head>/i, flat + '</head>') : flat + filled;
				pages.push(`<iframe srcdoc="${esc(doc)}" scrolling="no"></iframe>`);
			}
			const wrapper = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(program?.name ?? 'certificates')}</title>
<style>@page{size:A4;margin:0}html,body{margin:0;background:#fff}
iframe{display:block;border:0;width:${PW}px;height:${PH}px;page-break-after:always;break-after:page;overflow:hidden}
iframe:last-child{page-break-after:auto;break-after:auto}</style></head><body>${pages.join('')}</body></html>`;
			const frame = document.createElement('iframe');
			frame.style.cssText = `position:fixed;left:-99999px;top:0;width:${PW}px;height:${PH}px;border:0`;
			frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
			document.body.appendChild(frame);
			await new Promise<void>((resolve) => {
				frame.onload = () => resolve();
				frame.srcdoc = wrapper;
			});
			const inner = [...(frame.contentDocument?.querySelectorAll('iframe') ?? [])];
			await Promise.all(inner.map((i) => new Promise<void>((res) => {
				if (i.contentDocument?.readyState === 'complete' && i.contentDocument.body?.childNodes.length) return res();
				i.onload = () => res();
				setTimeout(res, 5000);
			})));
			await new Promise((r) => setTimeout(r, 600)); // fonts / images
			frame.contentWindow?.addEventListener('afterprint', () => frame.remove());
			frame.contentWindow?.print();
			setTimeout(() => frame.remove(), 120000);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			exporting = false;
		}
	}

	// ---- add certificate dialog ----
	let dialog: HTMLDialogElement | undefined = $state();
	let open = $state(false);
	let values = $state<Record<string, string>>({});
	let saving = $state(false);
	let formError = $state('');

	const RE = /\{\{\s*([\w.-]+)\s*\}\}/g;
	const fields = $derived(tpl ? [...new Set([...tpl.html.matchAll(RE)].map((m) => m[1]))] : []);
	const complete = $derived(!!tpl && fields.every((f) => values[f]?.trim()));
	const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	const preview = $derived((tpl?.html ?? '').replace(RE, (_, p: string) => esc(values[p] ?? '')));

	async function openDialog() {
		values = {};
		formError = '';
		open = true;
		dialog?.showModal();
	}
	function closeDialog() {
		open = false;
		dialog?.close();
	}
	/** Program created before templates were required: assign one now. */
	let assigning = $state(false);
	async function assign() {
		if (!program || !chosen) return;
		assigning = true;
		error = '';
		try {
			await connect();
			await setProgramTemplate(program.id, chosen);
			program = { ...program, templateId: chosen };
			tpl = await getTemplate(chosen);
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			assigning = false;
		}
	}
	async function save() {
		if (!program || !tpl) return;
		saving = true;
		formError = '';
		try {
			await connect();
			const data = Object.fromEntries(fields.map((f) => [f, values[f].trim()]));
			await createCertificate(program, tpl, data);
			closeDialog();
			await load();
		} catch (e) {
			formError = e instanceof Error ? e.message : String(e);
		} finally {
			saving = false;
		}
	}
</script>

<section>
	{#if !connected && !program}
		<div class="rounded-2xl border border-dashed p-10 text-center">
			<p class="text-sm font-medium">Google Drive session expired</p>
			<Button class="mt-4 rounded-full" onclick={reconnect}>Reconnect Google Drive</Button>
		</div>
	{:else if loading && !program}
		<div class="space-y-3" aria-busy="true">
			<div class="bg-muted h-6 w-1/4 animate-pulse rounded"></div>
			<div class="bg-muted h-4 w-1/3 animate-pulse rounded"></div>
			<div class="bg-muted mt-4 h-64 animate-pulse rounded-2xl"></div>
		</div>
	{:else if error && !program}
		<p class="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>
	{:else if program}
		<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
			<div class="min-w-0">
				<h2 class="truncate text-base font-semibold tracking-tight">{program.name}</h2>
				<p class="text-muted-foreground mt-0.5 text-sm">{program.description || 'No description'} · Template: {tpl?.name ?? (program.templateId ? '…' : 'not set')} · {files.length} certificate{files.length === 1 ? '' : 's'}</p>
			</div>
			<div class="flex items-center gap-2">
				<Button variant="outline" class="rounded-full" onclick={downloadPdf} disabled={exporting || !selectedFiles.length} title={selectedFiles.length ? '' : 'Select certificates first'}><DownloadIcon class="size-4" /> {exporting ? 'Preparing…' : selectedFiles.length ? `Download PDF (${selectedFiles.length})` : 'Download PDF'}</Button>
				<Button variant="outline" class="rounded-full" href={program.folderLink} target="_blank" rel="noopener"><ExternalLinkIcon class="size-4" /> Open in Drive</Button>
				<Button variant="outline" class="rounded-full" href="/dashboard/programs/{program.id}/bulk" disabled={!program.templateId}><FileSpreadsheetIcon class="size-4" /> Bulk add (CSV)</Button>
				<Button class="rounded-full" onclick={openDialog} disabled={!program.templateId}><PlusIcon class="size-4" /> Add certificate</Button>
			</div>
		</div>
		{#if error}<p class="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>{/if}

		{#if !program.templateId}
			<div class="mx-auto max-w-md rounded-2xl border p-6 text-center">
				<p class="text-sm font-medium">Select a template to continue</p>
				<p class="text-muted-foreground mt-1 text-sm">Every certificate in this program is issued from one template.</p>
				<select aria-label="Template" bind:value={chosen} class="bg-background mt-4 h-10 w-full rounded-lg border px-2 text-sm">
					<option value="">{templates.length ? 'Select a template…' : 'No templates yet'}</option>
					{#each templates as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
				</select>
				<Button class="mt-3 w-full rounded-full" disabled={!chosen || assigning} onclick={assign}>{assigning ? 'Saving…' : 'Continue'}</Button>
			</div>
		{:else if files.length === 0}
			<div class="rounded-2xl border border-dashed p-10 text-center">
				<p class="text-sm font-medium">No certificates yet</p>
				<p class="text-muted-foreground mt-1 text-sm">Each certificate is saved as <code>CERT-….json</code> in this program's folder.</p>
			</div>
		{:else}
			<div class="bg-background overflow-hidden rounded-2xl border">
				<table class="w-full text-left text-sm">
					<thead class="bg-muted/50 text-muted-foreground text-xs">
						<tr><th class="w-10 px-4 py-2"><input type="checkbox" aria-label="Select all" checked={allSelected} onchange={toggleAll} class="size-4 cursor-pointer" /></th><th class="px-4 py-2 font-medium">Certificate</th><th class="px-4 py-2 font-medium">Recipient data</th><th class="px-4 py-2 font-medium">Template</th><th class="px-4 py-2 font-medium">Issued</th><th class="px-4 py-2"></th></tr>
					</thead>
					<tbody>
						{#each files as f (f.fileId)}
							{@const r = records[f.fileId]}
							<tr class="border-t {selected[f.fileId] ? 'bg-muted/40' : ''}">
									<td class="px-4 py-3"><input type="checkbox" aria-label="Select {f.name}" bind:checked={selected[f.fileId]} class="size-4 cursor-pointer" /></td>
								<td class="px-4 py-3 font-mono text-xs">{f.name}</td>
								<td class="px-4 py-3">{#if r}{summary(r)}{:else}<span class="bg-muted inline-block h-3 w-32 animate-pulse rounded"></span>{/if}</td>
								<td class="text-muted-foreground px-4 py-3">{r?.template.name ?? ''}</td>
								<td class="text-muted-foreground px-4 py-3 whitespace-nowrap">{new Date(f.createdTime).toLocaleDateString()}</td>
								<td class="px-4 py-3 text-right whitespace-nowrap">
									<Button variant="ghost" size="icon" class="size-8" aria-label="Copy link" onclick={() => copy(f.fileId, f.link)}>
										{#if copied === f.fileId}<CheckIcon class="size-4" />{:else}<CopyIcon class="size-4" />{/if}
									</Button>
									<Button variant="ghost" size="icon" class="size-8" aria-label="Copy verify link" title="Copy verify link" onclick={() => copyVerify(f)}>
										{#if copied === 'v' + f.fileId}<CheckIcon class="size-4" />{:else}<ShieldCheckIcon class="size-4" />{/if}
									</Button>
									{#if confirming === f.fileId}
										<Button variant="destructive" size="sm" disabled={deleting === f.fileId} onclick={() => remove(f)}>{deleting === f.fileId ? 'Deleting…' : 'Delete'}</Button>
										<Button variant="ghost" size="sm" disabled={deleting === f.fileId} onclick={() => (confirming = '')}>Cancel</Button>
									{:else}
										<Button variant="ghost" size="icon" class="size-8" aria-label="Delete {f.name}" onclick={() => (confirming = f.fileId)}><Trash2Icon class="size-4" /></Button>
									{/if}
									<Button variant="ghost" size="icon" class="size-8" href={f.link} target="_blank" rel="noopener" aria-label="Open {f.name} in Drive"><ExternalLinkIcon class="size-4" /></Button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	{/if}
</section>

<dialog bind:this={dialog} onclose={() => (open = false)} class="bg-background text-foreground m-auto w-[min(60rem,95vw)] rounded-2xl border p-0 shadow-xl backdrop:bg-black/50">
	{#if open}
		<div class="flex items-center justify-between border-b px-5 py-4">
			<div>
				<h3 class="font-semibold">Add certificate</h3>
				<p class="text-muted-foreground text-sm">Saved as <span class="font-mono">CERT-….json</span> with the template link and this data.</p>
			</div>
			<Button variant="ghost" size="sm" onclick={closeDialog}>Close</Button>
		</div>
		<form onsubmit={(e) => { e.preventDefault(); save(); }}>
			<div class="grid gap-5 p-5 md:grid-cols-[300px_1fr]">
				<div class="space-y-3">
					{#if !tpl}
						<div class="bg-muted h-9 animate-pulse rounded-lg"></div>
						<div class="bg-muted h-9 animate-pulse rounded-lg"></div>
					{:else}
						<p class="text-muted-foreground text-xs">Template: <span class="text-foreground font-medium">{tpl.name}</span></p>
						{#each fields as f (f)}
							<div>
								<label class="mb-1 block text-sm font-medium" for="c-{f}">{f}</label>
								<input id="c-{f}" bind:value={values[f]} class="bg-background focus-visible:ring-ring/40 h-9 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-[3px]" />
							</div>
						{:else}
							<p class="text-muted-foreground text-xs">This template has no {'{{placeholders}}'} to fill.</p>
						{/each}
					{/if}
				</div>
				<div class="h-96 overflow-hidden rounded-xl border">
					{#if tpl?.html}
						<iframe title="Preview" sandbox="" srcdoc={preview} class="h-full w-full border-0 bg-white"></iframe>
					{:else}
						<p class="text-muted-foreground grid h-full place-items-center text-sm">No template to preview.</p>
					{/if}
				</div>
			</div>
			{#if formError}<p class="px-5 pb-2 text-sm text-red-600" role="alert">{formError}</p>{/if}
			<div class="flex justify-end gap-2 border-t p-4">
				<Button type="button" variant="outline" onclick={closeDialog} disabled={saving}>Cancel</Button>
				<Button type="submit" disabled={saving || !complete}>{saving ? 'Saving…' : 'Create certificate'}</Button>
			</div>
		</form>
	{/if}
</dialog>
