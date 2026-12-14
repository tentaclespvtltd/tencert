import * as drive from './drive';
import type { DriveFile } from './drive';

export type Asset = DriveFile;

import { auth } from './auth.svelte';

export const store = $state({
	items: [] as Asset[],
	get connected() {
		return !!auth.accessToken;
	},
	busy: false,
	error: ''
});

async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
	store.busy = true;
	store.error = '';
	try {
		return await fn();
	} catch (e) {
		store.error = e instanceof Error ? e.message : String(e);
	} finally {
		store.busy = false;
	}
}

export const connectDrive = () =>
	run(async () => {
		await drive.connect();
		store.items = await drive.listAssets();
	});

export const refresh = () => run(async () => (store.items = await drive.listAssets()));

/** PNG/JPEG -> WebP in the browser. Leaves SVG, GIF, WebP and non-images untouched. */
async function toWebp(file: File, quality = 0.85): Promise<File> {
	if (!['image/png', 'image/jpeg'].includes(file.type)) return file;
	try {
		const bmp = await createImageBitmap(file);
		const canvas = document.createElement('canvas');
		canvas.width = bmp.width;
		canvas.height = bmp.height;
		canvas.getContext('2d')!.drawImage(bmp, 0, 0); // keeps PNG transparency
		const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', quality));
		if (!blob || blob.size >= file.size) return file; // keep original if no gain
		return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
	} catch {
		return file;
	}
}

export const addAssets = (files: FileList | File[]) =>
	run(async () => {
		for (const f of files) store.items.unshift(await drive.uploadAsset(await toWebp(f)));
	});

export const renameAsset = (id: string, name: string) =>
	run(async () => {
		await drive.renameAssetFile(id, name);
		const a = store.items.find((x) => x.id === id);
		if (a) a.name = name;
	});

export const deleteAsset = (id: string) =>
	run(async () => {
		await drive.deleteAssetFile(id);
		store.items = store.items.filter((x) => x.id !== id);
	});

/** Load the list automatically when a token is available (e.g. right after login). */
export const loadIfConnected = () => (auth.accessToken ? refresh() : undefined);

