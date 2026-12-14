import type { CertificateRecord } from './drive';

// Verification runs through a small Apps Script web app (see apps-script/Code.gs),
// so no sign-in and no public Drive sharing are needed.
const URL = import.meta.env.VITE_VERIFY_URL as string | undefined;

export type Verified = {
	record: CertificateRecord;
	html: string;
	createdTime: string;
	filename: string;
};

export class VerifyError extends Error {
	constructor(
		public kind: 'config' | 'notfound' | 'revoked' | 'invalid' | 'network',
		message: string
	) {
		super(message);
	}
}

const MESSAGES: Record<string, string> = {
	notfound: 'No certificate was found for this link.',
	revoked: 'This certificate has been revoked.',
	invalid: 'This certificate could not be verified.'
};

export async function verifyCertificate(fileId: string): Promise<Verified> {
	if (!URL) throw new VerifyError('config', 'Verification is not configured (missing VITE_VERIFY_URL).');
	let data;
	try {
		const r = await fetch(`${URL}?id=${encodeURIComponent(fileId)}`);
		data = await r.json();
	} catch {
		throw new VerifyError('network', 'Could not reach the verification service.');
	}
	if (!data?.ok) {
		const kind = (data?.error in MESSAGES ? data.error : 'invalid') as 'notfound' | 'revoked' | 'invalid';
		throw new VerifyError(kind, MESSAGES[kind]);
	}
	return data as Verified;
}
