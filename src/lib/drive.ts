// Google Drive root: https://drive.google.com/drive/folders/15SwjteTjUy3aCELUGISZgQadjOHdsA1_
export const DRIVE_ROOT_FOLDER_ID = '15SwjteTjUy3aCELUGISZgQadjOHdsA1_';
// Assets folder: https://drive.google.com/drive/folders/1OSb011jFsPCg0JuxgaFgnOgfwK2sYsip
export const ASSETS_FOLDER_ID = '1OSb011jFsPCg0JuxgaFgnOgfwK2sYsip';
const API = 'https://www.googleapis.com/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';

export const slugify = (s: string) =>
	s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export type DriveFile = {
	id: string;
	name: string;
	size: number;
	mimeType: string;
	createdTime: string;
	/** Drive page link (opens in Drive) */
	link: string;
	/** Direct URL usable in <img src> */
	directUrl: string;
};

// ---- auth: token comes from the login (see auth.svelte.ts) ----------------
import { auth } from './auth.svelte';

export const isConnected = () => !!auth.accessToken;

/** Only needed if the ~1h token has expired; must run from a click. */
export async function connect(): Promise<void> {
	if (!isConnected()) await auth.connectGoogle();
}

async function api(path: string, init: RequestInit = {}) {
	if (!isConnected()) throw new Error('Not connected to Google Drive');
	const r = await fetch(path.startsWith('http') ? path : API + path, {
		...init,
		headers: { Authorization: `Bearer ${auth.accessToken}`, ...(init.headers ?? {}) }
	});
	if (!r.ok) throw new Error(`Drive error ${r.status}: ${(await r.text()).slice(0, 200)}`);
	return r.status === 204 ? null : r.json();
}
const json = (body: unknown): RequestInit => ({
	body: JSON.stringify(body),
	headers: { 'Content-Type': 'application/json' }
});

// ---- helpers ---------------------------------------------------------------
const FIELDS = 'id,name,size,mimeType,createdTime,webViewLink';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const toFile = (f: any): DriveFile => ({
	id: f.id,
	name: f.name,
	size: Number(f.size ?? 0),
	mimeType: f.mimeType,
	createdTime: f.createdTime,
	link: f.webViewLink ?? `https://drive.google.com/file/d/${f.id}/view`,
	directUrl: `https://lh3.googleusercontent.com/d/${f.id}`
});

async function ensureFolder(name: string, parent: string): Promise<string> {
	const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='${FOLDER}' and '${parent}' in parents and trashed=false`;
	const found = await api(`/files?q=${encodeURIComponent(q)}&fields=files(id)`);
	if (found.files[0]) return found.files[0].id;
	const made = await api('/files?fields=id', {
		method: 'POST',
		...json({ name, mimeType: FOLDER, parents: [parent] })
	});
	return made.id;
}

async function upload(name: string, body: Blob, parent: string, mime: string): Promise<DriveFile> {
	const boundary = 'tencert' + crypto.randomUUID();
	const meta = JSON.stringify({ name, parents: [parent] });
	const form = new Blob([
		`--${boundary}\r\nContent-Type: application/json\r\n\r\n${meta}\r\n`,
		`--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`,
		body,
		`\r\n--${boundary}--`
	]);
	const f = await api(
		`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=${FIELDS}`,
		{ method: 'POST', body: form, headers: { 'Content-Type': `multipart/related; boundary=${boundary}` } }
	);
	return toFile(f);
}

const shareAnyone = (id: string) =>
	api(`/files/${id}/permissions`, { method: 'POST', ...json({ role: 'reader', type: 'anyone' }) });

// ---- assets: saved directly in ASSETS_FOLDER_ID -----------------------------------------
const assetsId = async () => ASSETS_FOLDER_ID;

export async function listAssets(): Promise<DriveFile[]> {
	const q = `'${await assetsId()}' in parents and trashed=false and mimeType!='${FOLDER}'`;
	const r = await api(`/files?q=${encodeURIComponent(q)}&fields=files(${FIELDS})&orderBy=createdTime desc&pageSize=200`);
	return r.files.map(toFile);
}
export async function uploadAsset(file: File): Promise<DriveFile> {
	const f = await upload(file.name, file, await assetsId(), file.type);
	await shareAnyone(f.id); // so the link works inside certificates
	return f;
}
export const renameAssetFile = (id: string, name: string) =>
	api(`/files/${id}`, { method: 'PATCH', ...json({ name }) });
export const deleteAssetFile = (id: string) => api(`/files/${id}`, { method: 'DELETE' });

// ---- templates: <root>/<template-name>/template.txt -------------------------
export type DriveTemplate = {
	id: string; // folder id
	slug: string;
	name: string;
	description: string;
	modifiedTime: string;
	folderLink: string;
	/** template.txt file id (if present) */
	fileId?: string;
};

/** Saves/overwrites <root>/<slug>/template.txt; title + description live on the folder. */
export async function uploadTemplate(name: string, html: string, description = ''): Promise<DriveFile> {
	try { localStorage.removeItem('tencert:templates:v1'); } catch { /* ignore */ }
	const slug = slugify(name);
	const folder = await ensureFolder(slug, DRIVE_ROOT_FOLDER_ID);
	await api(`/files/${folder}`, {
		method: 'PATCH',
		...json({ description, appProperties: { title: name.trim() } })
	});
	const q = `name='template.txt' and '${folder}' in parents and trashed=false`;
	const found = await api(`/files?q=${encodeURIComponent(q)}&fields=files(id)`);
	const blob = new Blob([html], { type: 'text/plain' });
	if (found.files[0]) {
		const f = await api(
			`https://www.googleapis.com/upload/drive/v3/files/${found.files[0].id}?uploadType=media&fields=${FIELDS}`,
			{ method: 'PATCH', body: blob, headers: { 'Content-Type': 'text/plain' } }
		);
		return toFile(f);
	}
	return upload('template.txt', blob, folder, 'text/plain');
}

// ---- caching + concurrency -------------------------------------------------
const LIST_KEY = 'tencert:templates:v1';
const htmlKey = (fileId: string, v: string) => `tencert:html:${fileId}:${v}`;
const mem = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

const lsGet = (k: string) => {
	try { return localStorage.getItem(k); } catch { return null; }
};
const lsSet = (k: string, v: string) => {
	try { localStorage.setItem(k, v); } catch { /* quota: ignore */ }
};

function createLimiter(max: number) {
	let active = 0;
	const queue: (() => void)[] = [];
	const next = () => {
		if (active >= max || !queue.length) return;
		active++;
		queue.shift()!();
	};
	return <T>(fn: () => Promise<T>) =>
		new Promise<T>((resolve, reject) => {
			queue.push(() => fn().then(resolve, reject).finally(() => { active--; next(); }));
			next();
		});
}
const limit = createLimiter(4);

export function getCachedTemplates(): DriveTemplate[] | null {
	const raw = lsGet(LIST_KEY);
	try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

/** Cached HTML for a template version, if we already have it. */
export function peekHtml(fileId: string | undefined, version: string): string | undefined {
	if (!fileId) return;
	const k = htmlKey(fileId, version);
	return mem.get(k) ?? lsGet(k) ?? undefined;
}

export function getCachedTemplate(id: string): (DriveTemplate & { html: string }) | null {
	const t = getCachedTemplates()?.find((x) => x.id === id);
	const html = t && peekHtml(t.fileId, t.modifiedTime);
	return t && html !== undefined ? { ...t, html } : null;
}

export async function listTemplates(): Promise<DriveTemplate[]> {
	const q = `'${DRIVE_ROOT_FOLDER_ID}' in parents and mimeType='${FOLDER}' and trashed=false`;
	const r = await api(
		`/files?q=${encodeURIComponent(q)}&fields=files(id,name,description,appProperties,modifiedTime,webViewLink)&orderBy=modifiedTime desc&pageSize=200`
	);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const folders: any[] = r.files;

	// one query per 40 folders instead of one per folder
	const fileOf = new Map<string, string>();
	const chunks: string[][] = [];
	for (let i = 0; i < folders.length; i += 40) chunks.push(folders.slice(i, i + 40).map((f) => f.id));
	await Promise.all(
		chunks.map(async (ids) => {
			const parents = ids.map((id) => `'${id}' in parents`).join(' or ');
			const fq = `name='template.txt' and trashed=false and (${parents})`;
			const res = await api(`/files?q=${encodeURIComponent(fq)}&fields=files(id,parents)&pageSize=200`);
			for (const f of res.files) fileOf.set(f.parents[0], f.id);
		})
	);

	const list: DriveTemplate[] = folders.map((f) => ({
		id: f.id,
		slug: f.name,
		name: f.appProperties?.title || f.name,
		description: f.description ?? '',
		modifiedTime: f.modifiedTime,
		folderLink: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
		fileId: fileOf.get(f.id)
	}));
	lsSet(LIST_KEY, JSON.stringify(list));
	return list;
}

/** Downloads (max 4 at once), de-duplicated and cached per file version. */
export function readTemplateHtml(fileId: string, version = ''): Promise<string> {
	const k = htmlKey(fileId, version);
	const hit = mem.get(k) ?? lsGet(k);
	if (hit !== null && hit !== undefined) {
		mem.set(k, hit);
		return Promise.resolve(hit);
	}
	const running = inflight.get(k);
	if (running) return running;
	const p = limit(async () => {
		if (!isConnected()) throw new Error('Not connected to Google Drive');
		const r = await fetch(`${API}/files/${fileId}?alt=media`, {
			headers: { Authorization: `Bearer ${auth.accessToken}` }
		});
		if (!r.ok) throw new Error(`Drive error ${r.status}`);
		const text = await r.text();
		mem.set(k, text);
		lsSet(k, text);
		return text;
	}).finally(() => inflight.delete(k));
	inflight.set(k, p);
	return p;
}

export async function getTemplate(folderId: string): Promise<DriveTemplate & { html: string }> {
	const fq = `name='template.txt' and '${folderId}' in parents and trashed=false`;
	const [f, found] = await Promise.all([
		api(`/files/${folderId}?fields=id,name,description,appProperties,modifiedTime,webViewLink`),
		api(`/files?q=${encodeURIComponent(fq)}&fields=files(id)`)
	]);
	const fileId: string | undefined = found.files[0]?.id;
	return {
		id: f.id,
		slug: f.name,
		name: f.appProperties?.title || f.name,
		description: f.description ?? '',
		modifiedTime: f.modifiedTime,
		folderLink: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
		fileId,
		html: fileId ? await readTemplateHtml(fileId, f.modifiedTime) : ''
	};
}

// ---- programs: <programs-root>/<program>/<certificateId>.json ---------------
// https://drive.google.com/drive/folders/1UVMoHVZKabzj1GgHzxl80w5-lSfAgL2e
export const PROGRAMS_FOLDER_ID = '1UVMoHVZKabzj1GgHzxl80w5-lSfAgL2e';

export type Program = {
	id: string;
	name: string;
	description: string;
	createdTime: string;
	folderLink: string;
	certificates: number;
	/** Template folder id this program issues certificates from */
	templateId: string;
};

export type CertificateRecord = {
	id: string;
	program: { id: string; name: string };
	template: { id: string; name: string; folderLink: string; fileId?: string; fileLink: string | null };
	data: Record<string, string>;
	issuedAt: string;
};

export type CertificateFile = { fileId: string; name: string; createdTime: string; link: string };

const PFIELDS = 'id,name,description,appProperties,createdTime,webViewLink';

export async function listPrograms(): Promise<Program[]> {
	const q = `'${PROGRAMS_FOLDER_ID}' in parents and mimeType='${FOLDER}' and trashed=false`;
	const r = await api(`/files?q=${encodeURIComponent(q)}&fields=files(${PFIELDS})&orderBy=createdTime desc&pageSize=200`);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const folders: any[] = r.files;
	const counts = new Map<string, number>();
	const chunks: string[][] = [];
	for (let i = 0; i < folders.length; i += 40) chunks.push(folders.slice(i, i + 40).map((f) => f.id));
	await Promise.all(
		chunks.map(async (ids) => {
			const parents = ids.map((id) => `'${id}' in parents`).join(' or ');
			const fq = `mimeType='application/json' and trashed=false and (${parents})`;
			const res = await api(`/files?q=${encodeURIComponent(fq)}&fields=files(parents)&pageSize=1000`);
			for (const f of res.files) counts.set(f.parents[0], (counts.get(f.parents[0]) ?? 0) + 1);
		})
	);
	return folders.map((f) => ({
		id: f.id,
		name: f.appProperties?.title || f.name,
		description: f.description ?? '',
		createdTime: f.createdTime,
		folderLink: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
		certificates: counts.get(f.id) ?? 0,
		templateId: f.appProperties?.templateId ?? ''
	}));
}

export async function createProgram(name: string, description: string, templateId: string): Promise<Program> {
	const title = name.trim();
	const q = `name='${title.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType='${FOLDER}' and '${PROGRAMS_FOLDER_ID}' in parents and trashed=false`;
	const found = await api(`/files?q=${encodeURIComponent(q)}&fields=files(id)`);
	if (found.files[0]) throw new Error(`A program named "${title}" already exists.`);
	const f = await api(`/files?fields=${PFIELDS}`, {
		method: 'POST',
		...json({
			name: title,
			mimeType: FOLDER,
			parents: [PROGRAMS_FOLDER_ID],
			description: description.trim(),
			appProperties: { title, templateId }
		})
	});
	return {
		id: f.id,
		name: title,
		description: description.trim(),
		createdTime: f.createdTime,
		folderLink: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
		certificates: 0,
		templateId
	};
}

export async function getProgram(id: string): Promise<Program> {
	const f = await api(`/files/${id}?fields=${PFIELDS}`);
	return {
		id: f.id,
		name: f.appProperties?.title || f.name,
		description: f.description ?? '',
		createdTime: f.createdTime,
		folderLink: f.webViewLink ?? `https://drive.google.com/drive/folders/${f.id}`,
		certificates: 0,
		templateId: f.appProperties?.templateId ?? ''
	};
}

export const setProgramTemplate = (programId: string, templateId: string) =>
	api(`/files/${programId}`, { method: 'PATCH', ...json({ appProperties: { templateId } }) });

export async function listCertificates(programId: string): Promise<CertificateFile[]> {
	const q = `'${programId}' in parents and mimeType='application/json' and trashed=false`;
	const r = await api(`/files?q=${encodeURIComponent(q)}&fields=files(id,name,createdTime,webViewLink)&orderBy=createdTime desc&pageSize=500`);
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return r.files.map((f: any) => ({
		fileId: f.id,
		name: f.name,
		createdTime: f.createdTime,
		link: f.webViewLink ?? `https://drive.google.com/file/d/${f.id}/view`
	}));
}

export async function readCertificate(fileId: string, version = ''): Promise<CertificateRecord> {
	return JSON.parse(await readTemplateHtml(fileId, version));
}

const newCertificateId = () =>
	'CERT-' + [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

/** Writes <programId>/<certificateId>.json with the template link and the certificate data. */
export async function createCertificate(
	program: { id: string; name: string },
	template: DriveTemplate,
	data: Record<string, string>
): Promise<CertificateRecord> {
	const id = newCertificateId();
	const record: CertificateRecord = {
		id,
		program: { id: program.id, name: program.name },
		template: {
			id: template.id,
			name: template.name,
			folderLink: template.folderLink,
			fileId: template.fileId,
			fileLink: template.fileId ? `https://drive.google.com/file/d/${template.fileId}/view` : null
		},
		data,
		issuedAt: new Date().toISOString()
	};
	await upload(`${id}.json`, new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }), program.id, 'application/json');
	return record;
}

/** Moves the certificate file to Drive's trash (recoverable for 30 days). */
export const trashCertificate = (fileId: string) =>
	api(`/files/${fileId}`, { method: 'PATCH', ...json({ trashed: true }) });

