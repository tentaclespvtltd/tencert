<script lang="ts">
	import { goto } from '$app/navigation';
	import { Button } from '#lib/components/ui/button';
	import TemplateEditor from '../../../../lib/TemplateEditor.svelte';
	import { slugify, uploadTemplate, connect } from '../../../../lib/drive';
	import FileTextIcon from '@lucide/svelte/icons/file-text';
	import CodeIcon from '@lucide/svelte/icons/code-xml';
	import CheckIcon from '@lucide/svelte/icons/check';
	import XIcon from '@lucide/svelte/icons/x';

	const steps = [
		{ title: 'Details', sub: 'Title & description', icon: FileTextIcon },
			{ title: 'Template', sub: 'HTML content', icon: CodeIcon },
		{ title: 'Review', sub: 'Confirm & create', icon: CheckIcon }
	];

	let step = $state(0);
	let name = $state('');
	let description = $state('');
	let html = $state('');
	let saving = $state(false);
	let error = $state('');

	const slug = $derived(slugify(name));
	const valid = $derived([name.trim().length > 0, html.trim().length > 0, true]);


	async function create() {
		saving = true;
		error = '';
		try {
			await connect();
			await uploadTemplate(name, html, description.trim());
			goto('/dashboard/templates');
		} catch (e) {
			error = e instanceof Error ? e.message : 'Upload failed';
			saving = false;
		}
	}
</script>

<div class="grid gap-6 lg:grid-cols-[260px_1fr]">
	<ol class="flex gap-2 lg:flex-col" aria-label="Steps">
		{#each steps as s, i}
			{@const Icon = s.icon}
			<li class="flex-1 lg:flex-none">
				<button
					type="button"
					disabled={i > step}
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

	<div class="bg-background rounded-2xl border">
		<div class="min-h-80 p-6">
			{#if step === 0}
				<h3 class="font-semibold">Template details</h3>
				<p class="text-muted-foreground mb-5 text-sm">Give your template a title and description.</p>
				<label class="mb-1 block text-sm font-medium" for="t-name">Title</label>
				<input id="t-name" bind:value={name} placeholder="e.g. Classic Completion" class="bg-background focus-visible:ring-ring/40 h-10 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-[3px]" />
				{#if slug}<p class="text-muted-foreground mt-1.5 font-mono text-xs">Drive folder: {slug}/</p>{/if}
				<label class="mt-4 mb-1 block text-sm font-medium" for="t-desc">Description</label>
				<textarea id="t-desc" bind:value={description} rows="4" placeholder="What is this template for?" class="bg-background focus-visible:ring-ring/40 w-full rounded-lg border px-3 py-2 text-sm outline-none focus-visible:ring-[3px]"></textarea>
			{:else if step === 1}
				<h3 class="font-semibold">Template HTML</h3>
				<p class="text-muted-foreground mb-5 text-sm">Saved to <span class="font-mono">{slug}/template.txt</span>. Write or import it, and preview it live. Reference images by their URL from the <a href="/dashboard/assets" class="underline underline-offset-4">Assets</a> page.</p>
				<TemplateEditor bind:value={html} />
			{:else}
				<h3 class="font-semibold">Review</h3>
				<p class="text-muted-foreground mb-5 text-sm">These files will be uploaded to Google Drive.</p>
				<p class="text-sm font-medium">{name}</p>
				<p class="text-muted-foreground mb-4 text-sm">{description || 'No description'}</p>
				<ul class="bg-muted/40 space-y-1 rounded-xl border p-4 font-mono text-xs">
					<li>{slug}/template.txt</li>
				</ul>
				{#if error}<p class="mt-3 text-sm text-red-600" role="alert">{error}</p>{/if}
			{/if}
		</div>

		<div class="flex justify-between border-t p-4">
			<Button variant="outline" disabled={step === 0 || saving} onclick={() => step--}>Previous</Button>
			{#if step < 2}
				<Button disabled={!valid[step]} onclick={() => step++}>Next</Button>
			{:else}
				<Button disabled={saving} onclick={create}>{saving ? 'Uploading…' : 'Create template'}</Button>
			{/if}
		</div>
	</div>
</div>
