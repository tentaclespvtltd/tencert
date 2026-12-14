<script lang="ts">
	import { goto } from '$app/navigation';
	import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
	let value = $state('');
	function go() {
		// accepts a full verify link or a bare id
		const id = value.trim().match(/\/verify\/([^/?#\s]+)/)?.[1] ?? value.trim();
		if (id) goto(`/verify/${id}`);
	}
</script>

<div class="fixed inset-0 grid place-items-center bg-[#525659] p-4 text-white">
	<form onsubmit={(e) => { e.preventDefault(); go(); }} class="w-full max-w-md rounded-xl bg-[#323639] p-6 shadow-2xl">
		<ShieldCheckIcon class="size-8 text-emerald-400" />
		<h1 class="mt-3 text-lg font-semibold">Verify a certificate</h1>
		<p class="mt-1 text-sm text-white/60">Paste the verification link or certificate code.</p>
		<input bind:value placeholder="https://…/verify/…" aria-label="Verification link" class="mt-4 h-10 w-full rounded-lg bg-black/30 px-3 text-sm outline-none placeholder:text-white/40 focus:ring-2 focus:ring-white/30" />
		<button type="submit" disabled={!value.trim()} class="mt-3 h-10 w-full rounded-lg bg-white text-sm font-medium text-black disabled:opacity-50">Verify</button>
	</form>
</div>
