<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { verifyCertificate, VerifyError, type Verified } from '../../../lib/verify';
	import MinusIcon from '@lucide/svelte/icons/minus';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import PrinterIcon from '@lucide/svelte/icons/printer';
	import MaximizeIcon from '@lucide/svelte/icons/maximize';
	import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
	import ShieldAlertIcon from '@lucide/svelte/icons/shield-alert';

	const PAGE_W = 794; // A4 @ 96dpi
	const PAGE_H = 1123;
	const RE = /\{\{\s*([\w.-]+)\s*\}\}/g;

	let v = $state<Verified | null>(null);
	let err = $state<VerifyError | null>(null);
	let loading = $state(true);
	let zoom = $state(1);
	let info = $state(false);
	let vw = $state(1000);
	let frame: HTMLIFrameElement | undefined = $state();
	let fitted = false;

	const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	// flatten the template's outer margins/background so only the certificate sheet is shown
	const FLAT = '<style>html,body{background:#fff!important;margin:0!important;padding:0!important;min-height:0!important;overflow:hidden!important}</style>';
	const filled = $derived(v ? v.html.replace(RE, (_, p: string) => esc(v!.record.data[p] ?? '')) : '');
	const doc = $derived(/<\/head>/i.test(filled) ? filled.replace(/<\/head>/i, FLAT + '</head>') : FLAT + filled);

	const PAD = 48; // breathing room kept above/below the real content
	let contentH = $state(PAGE_H); // full iframe document height
	let cropTop = $state(0); // empty space trimmed from the top
	let viewH = $state(PAGE_H); // visible (trimmed) height
	const pages = $derived(Math.max(1, Math.round(viewH / PAGE_H)));
	function measure() {
		const d = frame?.contentDocument;
		if (!d) return;
		const h = d.documentElement.scrollHeight;
		if (!h || h < 300) return;
		// find the vertical extent of what is actually visible (text, images, rules)
		let top = Infinity;
		let bottom = -Infinity;
		const grow = (r: DOMRect) => {
			if (r.width < 1 || r.height < 1) return;
			top = Math.min(top, r.top);
			bottom = Math.max(bottom, r.bottom);
		};
		const w = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
		const range = d.createRange();
		for (let n = w.nextNode(); n; n = w.nextNode()) {
			if (!n.textContent?.trim()) continue;
			range.selectNodeContents(n);
			grow(range.getBoundingClientRect());
		}
		d.body.querySelectorAll('img,svg,hr,canvas,video').forEach((el) => grow(el.getBoundingClientRect()));
		contentH = h;
		if (top === Infinity) {
			cropTop = 0;
			viewH = h;
			return;
		}
		const y = d.defaultView?.scrollY ?? 0;
		cropTop = Math.max(0, Math.floor(top + y - PAD));
		viewH = Math.max(300, Math.min(h, Math.ceil(bottom + y + PAD)) - cropTop);
	}
	function onLoad() {
		measure();
		setTimeout(measure, 400); // after fonts/images settle
	}
	const title = $derived(v ? `${v.record.id}.pdf` : 'Certificate');

	const fit = () => (zoom = Math.min(1.25, Math.max(0.3, (vw - 48) / PAGE_W)));
	const clamp = (z: number) => Math.min(3, Math.max(0.25, Math.round(z * 100) / 100));

	onMount(async () => {
		const t0 = Date.now();
		try {
			const res = await verifyCertificate(page.params.id!);
			const wait = 1200 - (Date.now() - t0); // let the progress be seen
			if (wait > 0) await new Promise((r) => setTimeout(r, wait));
			v = res;
			document.title = `${v.record.id} – Certificate verification`;
		} catch (e) {
			err = e instanceof VerifyError ? e : new VerifyError('network', 'Something went wrong.');
		} finally {
			loading = false;
		}
	});
	$effect(() => {
		if (v && !fitted) {
			fitted = true;
			fit();
		}
	});
	const print = () => frame?.contentWindow?.print();
</script>

<svelte:window bind:innerWidth={vw} onclick={() => (info = false)} />

<div class="fixed inset-0 flex flex-col bg-[#525659] text-white">
	<!-- toolbar -->
	<header class="flex h-14 shrink-0 items-center gap-3 bg-[#323639] px-4 shadow-md">
		<span class="grid size-8 place-items-center rounded-md bg-white/10">
			{#if err}<ShieldAlertIcon class="size-4 text-red-400" />{:else}<ShieldCheckIcon class="size-4 {v ? 'text-emerald-400' : 'text-white/50'}" />{/if}
		</span>
		<div class="min-w-0 flex-1">
			<p class="truncate text-sm font-medium">{title}</p>
			<p class="truncate text-xs text-white/60">
				{#if v}Verified · {v.record.program.name}{:else if err}Not verified{:else}Verifying…{/if}
			</p>
		</div>
		{#if v}
			<div class="relative">
				<button onclick={(e) => { e.stopPropagation(); info = !info; }} aria-expanded={info} class="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25">
					<ShieldCheckIcon class="size-3.5" /> Verified
				</button>
				{#if info}
					<div class="absolute right-0 z-20 mt-2 w-72 rounded-lg bg-[#202124] p-4 text-sm shadow-2xl ring-1 ring-white/10">
						<p class="flex items-center gap-2 font-medium text-emerald-400"><ShieldCheckIcon class="size-4" /> Authentic certificate</p>
						<dl class="mt-3 grid grid-cols-[90px_1fr] gap-y-1.5 text-white/80">
							<dt class="text-white/50">ID</dt><dd class="font-mono text-xs leading-5">{v.record.id}</dd>
							<dt class="text-white/50">Program</dt><dd>{v.record.program.name}</dd>
							<dt class="text-white/50">Template</dt><dd>{v.record.template.name}</dd>
							<dt class="text-white/50">Issued</dt><dd>{new Date(v.record.issuedAt || v.createdTime).toLocaleDateString(undefined, { dateStyle: 'long' })}</dd>
						</dl>
					</div>
				{/if}
			</div>
			<div class="hidden items-center gap-1 sm:flex">
				<span class="rounded bg-black/30 px-2 py-0.5 text-xs tabular-nums">1</span>
				<span class="text-xs text-white/60">/ {pages}</span>
			</div>
			<div class="flex items-center gap-1">
				<button class="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Zoom out" onclick={() => (zoom = clamp(zoom - 0.1))}><MinusIcon class="size-4" /></button>
				<span class="w-12 rounded bg-black/30 py-0.5 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
				<button class="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Zoom in" onclick={() => (zoom = clamp(zoom + 0.1))}><PlusIcon class="size-4" /></button>
				<button class="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Fit to width" onclick={fit}><MaximizeIcon class="size-4" /></button>
				<button class="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Print or save as PDF" onclick={print}><PrinterIcon class="size-4" /></button>
			</div>
		{/if}
	</header>

	<!-- document area -->
	<main class="min-h-0 flex-1 overflow-auto">
		{#if loading}
			<div class="grid h-full place-items-center" aria-busy="true" aria-label="Verifying certificate">
				<div class="relative grid size-20 place-items-center">
					<svg viewBox="0 0 80 80" class="spin absolute inset-0 size-full">
						<circle cx="40" cy="40" r="37" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="58 175" />
					</svg>
					<ShieldCheckIcon class="size-8 text-emerald-400" />
				</div>
			</div>
		{:else if err}
			<div class="mx-auto mt-24 max-w-md px-6 text-center">
				<ShieldAlertIcon class="mx-auto size-12 {err.kind === 'revoked' ? 'text-amber-400' : 'text-red-400'}" />
				<h1 class="mt-4 text-lg font-semibold">{err.kind === 'revoked' ? 'Certificate revoked' : 'Could not verify this certificate'}</h1>
				<p class="mt-2 text-sm text-white/70">{err.message}</p>
			</div>
		{:else if v}
			<div class="mx-auto my-6 shrink-0 overflow-hidden shadow-2xl" style="width:{PAGE_W * zoom}px;height:{viewH * zoom}px">
				<iframe
					bind:this={frame}
					title="Certificate {v.record.id}"
					sandbox="allow-same-origin allow-modals"
					srcdoc={doc}
					scrolling="no"
					onload={onLoad}
					class="origin-top-left border-0 bg-white"
					style="width:{PAGE_W}px;height:{contentH}px;transform:scale({zoom}) translateY({-cropTop}px);"
				></iframe>
			</div>
		{/if}
	</main>
</div>

<style>
	.spin { animation: spin 1s linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }
	@media (prefers-reduced-motion: reduce) { .spin { animation-duration: 3s; } }
</style>
