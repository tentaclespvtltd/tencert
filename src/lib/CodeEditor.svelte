<script lang="ts">
	import { onMount } from 'svelte';
	import { mode } from 'mode-watcher';
	import { EditorView, basicSetup } from 'codemirror';
	import { Compartment } from '@codemirror/state';
	import { html } from '@codemirror/lang-html';
	import { oneDark } from '@codemirror/theme-one-dark';

	let { value = $bindable(''), class: cls = '' }: { value?: string; class?: string } = $props();

	let host: HTMLDivElement;
	let view: EditorView;
	const theme = new Compartment();

	onMount(() => {
		view = new EditorView({
			parent: host,
			doc: value,
			extensions: [
				basicSetup,
				html(),
				EditorView.lineWrapping,
				theme.of([]),
				EditorView.theme({ '&': { height: '100%', fontSize: '13px' }, '.cm-scroller': { overflow: 'auto' } }),
				EditorView.updateListener.of((u) => {
					if (u.docChanged) value = u.state.doc.toString();
				})
			]
		});
		return () => view.destroy();
	});

	// follow app theme
	$effect(() => {
		view?.dispatch({ effects: theme.reconfigure(mode.current === 'dark' ? oneDark : []) });
	});

	// external changes (e.g. uploaded file)
	$effect(() => {
		if (view && value !== view.state.doc.toString())
			view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
	});
</script>

<div bind:this={host} class="overflow-hidden rounded-lg border {cls}"></div>
