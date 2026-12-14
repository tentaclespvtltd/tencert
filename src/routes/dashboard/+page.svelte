<script lang="ts">
	import { certificates, programs } from '../../lib/data';
	import EllipsisVerticalIcon from '@lucide/svelte/icons/ellipsis-vertical';
	import AwardIcon from '@lucide/svelte/icons/award';
	import SearchIcon from '@lucide/svelte/icons/search';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '#lib/components/ui/button';

	const tones: Record<string, { card: string; icon: string }> = {
		blue: { card: 'from-blue-100/80 to-blue-50/40 dark:from-blue-500/15 dark:to-blue-500/5', icon: 'bg-blue-500/15 text-blue-600 dark:text-blue-400' },
		green: { card: 'from-emerald-100/80 to-emerald-50/40 dark:from-emerald-500/15 dark:to-emerald-500/5', icon: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
		purple: { card: 'from-violet-100/80 to-violet-50/40 dark:from-violet-500/15 dark:to-violet-500/5', icon: 'bg-violet-500/15 text-violet-600 dark:text-violet-400' },
		amber: { card: 'from-amber-100/80 to-amber-50/40 dark:from-amber-500/15 dark:to-amber-500/5', icon: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' }
	};
	const badge: Record<string, string> = {
		Issued: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
		Draft: 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
		Revoked: 'bg-red-500/15 text-red-700 dark:text-red-400'
	};

	const filters = ['All', 'Issued', 'Draft', 'Revoked'] as const;
	let query = $state('');
	let status = $state<(typeof filters)[number]>('All');

	const rows = $derived(
		certificates.filter(
			(c) =>
				(status === 'All' || c.status === status) &&
				`${c.recipient} ${c.email} ${c.program} ${c.id}`.toLowerCase().includes(query.trim().toLowerCase())
		)
	);
	const total = programs.reduce((n, p) => n + p.issued, 0);
</script>

<div class="space-y-10">
	<section aria-labelledby="programs-h">
		<div class="mb-4 flex items-baseline justify-between">
			<div>
				<h2 id="programs-h" class="text-base font-semibold tracking-tight">Programs</h2>
				<p class="text-muted-foreground mt-0.5 text-sm">{programs.length} programs · {total} certificates issued</p>
			</div>
			<a href="/dashboard/programs" class="text-muted-foreground hover:text-foreground flex items-center gap-1 text-sm transition-colors">
				View all <ArrowRightIcon class="size-3.5" />
			</a>
		</div>
		<div class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
			{#each programs as p (p.id)}
				<a
					href="/dashboard/programs"
					class="group bg-gradient-to-br flex min-h-36 flex-col justify-between rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none motion-reduce:hover:translate-y-0 {tones[p.tone].card}"
				>
					<span class="grid size-9 place-items-center rounded-xl {tones[p.tone].icon}">
						<AwardIcon class="size-4.5" />
					</span>
					<div>
						<p class="text-sm leading-tight font-medium">{p.name}</p>
						<p class="mt-1.5 text-2xl leading-none font-semibold tracking-tight tabular-nums">{p.issued}</p>
						<p class="text-muted-foreground mt-1 text-xs">Updated {p.updated}</p>
					</div>
				</a>
			{/each}
		</div>
	</section>

	<section aria-labelledby="certs-h">
		<div class="mb-4 flex flex-wrap items-end justify-between gap-3">
			<div>
				<h2 id="certs-h" class="text-base font-semibold tracking-tight">Certificates</h2>
				<p class="text-muted-foreground mt-0.5 text-sm">{rows.length} of {certificates.length} shown</p>
			</div>
			<div class="flex flex-wrap items-center gap-2">
				<div class="relative">
					<SearchIcon class="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<input
						type="search"
						bind:value={query}
						placeholder="Search certificates"
						aria-label="Search certificates"
						class="bg-background focus-visible:ring-ring/40 h-9 w-56 rounded-full border pr-3 pl-9 text-sm outline-none focus-visible:ring-[3px]"
					/>
				</div>
				<div class="bg-muted flex rounded-full p-0.5" role="group" aria-label="Filter by status">
					{#each filters as f}
						<button
							type="button"
							aria-pressed={status === f}
							onclick={() => (status = f)}
							class="rounded-full px-3 py-1.5 text-xs font-medium transition-colors {status === f ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
						>
							{f}
						</button>
					{/each}
				</div>
			</div>
		</div>

		<div class="bg-background overflow-x-auto rounded-2xl border">
			<table class="w-full min-w-[720px] whitespace-nowrap text-left text-sm">
				<thead class="text-muted-foreground bg-muted/40 text-xs">
					<tr class="border-b">
						<th class="px-5 py-3 font-medium">Recipient</th>
						<th class="px-5 py-3 font-medium">Program</th>
						<th class="px-5 py-3 font-medium">Issued</th>
						<th class="px-5 py-3 font-medium">ID</th>
						<th class="px-5 py-3 font-medium">Issued by</th>
						<th class="px-5 py-3 font-medium">Status</th>
						<th class="w-10"><span class="sr-only">Actions</span></th>
					</tr>
				</thead>
				<tbody>
					{#each rows as c (c.id)}
						<tr class="hover:bg-muted/40 border-b transition-colors last:border-0">
							<td class="px-5 py-3.5">
								<p class="font-medium">{c.recipient}</p>
								<p class="text-muted-foreground text-xs">{c.email}</p>
							</td>
							<td class="px-5 py-3.5">{c.program}</td>
							<td class="text-muted-foreground px-5 py-3.5">{c.issuedAt}</td>
							<td class="px-5 py-3.5 font-mono text-xs">{c.id}</td>
							<td class="px-5 py-3.5">{c.issuedBy}</td>
							<td class="px-5 py-3.5">
								<span class="rounded-full px-2.5 py-1 text-xs font-medium {badge[c.status]}">{c.status}</span>
							</td>
							<td class="px-3">
								<Button variant="ghost" size="icon" class="size-8" aria-label="Actions for {c.id}">
									<EllipsisVerticalIcon class="size-4" />
								</Button>
							</td>
						</tr>
					{:else}
						<tr>
							<td colspan="7" class="text-muted-foreground px-5 py-14 text-center text-sm">
								No certificates match your search.
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</div>
