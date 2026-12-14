const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const STORAGE_KEY = 'tencert:credential';
const TOKEN_KEY = 'tencert:access-token';

/** Scopes requested when the user connects Drive & Sheets. */
export const GOOGLE_SCOPES = [
	'openid',
	'email',
	'profile',
	'https://www.googleapis.com/auth/drive',
	'https://www.googleapis.com/auth/spreadsheets'
];

export type User = {
	sub: string;
	name: string;
	email: string;
	picture?: string;
};

class Auth {
	user = $state<User | null>(null);
	ready = $state(false);
	/** True once the saved session has been read from storage. */
	loaded = $state(false);
	/** Access token for Drive/Sheets APIs (null until the user grants access). */
	accessToken = $state<string | null>(null);

	/** Restore a saved session (no Google script needed). */
	restore() {
		try {
			this.user = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
		} catch {
			this.user = null;
		}
		this.restoreToken();
		this.loaded = true;
	}

	/** Restore session and load the Google script. */
	async init() {
		if (!CLIENT_ID) throw new Error('Set VITE_GOOGLE_CLIENT_ID in .env');
		this.restore();
		await loadScript('https://accounts.google.com/gsi/client');
		this.ready = true;
	}

	/** One popup: signs the user in AND grants Drive/Sheets access. Call from a click. */
	async signIn() {
		const token = await this.connectGoogle();
		const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
			headers: { Authorization: `Bearer ${token}` }
		});
		if (!r.ok) throw new Error('Could not read your Google profile');
		const u = await r.json();
		const user: User = { sub: u.sub, name: u.name, email: u.email, picture: u.picture };
		localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
		this.user = user;
	}

	private restoreToken() {
		try {
			const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null');
			if (t && t.expiresAt > Date.now()) this.accessToken = t.token;
			else sessionStorage.removeItem(TOKEN_KEY);
		} catch {
			sessionStorage.removeItem(TOKEN_KEY);
		}
	}

	/** Ask for Drive + Sheets access. Must be called from a user click (opens a popup). */
	connectGoogle() {
		return new Promise<string>((resolve, reject) => {
			const client = google.accounts.oauth2.initTokenClient({
				client_id: CLIENT_ID!,
				scope: GOOGLE_SCOPES.join(' '),
				callback: (res) => {
					if (res.error) return reject(new Error(res.error_description ?? res.error));
					const ms = Number(res.expires_in) * 1000;
					this.accessToken = res.access_token;
					sessionStorage.setItem(
						TOKEN_KEY,
						JSON.stringify({ token: res.access_token, expiresAt: Date.now() + ms - 60_000 })
					);
					resolve(res.access_token);
				},
				error_callback: (e) => reject(new Error(e.message ?? e.type))
			});
			client.requestAccessToken({ login_hint: this.user?.email });
		});
	}

	signOut() {
		if (typeof google !== 'undefined') {
			google.accounts.id.disableAutoSelect();
			if (this.accessToken) google.accounts.oauth2.revoke(this.accessToken);
		}
		localStorage.removeItem(STORAGE_KEY);
		sessionStorage.removeItem(TOKEN_KEY);
		// drop cached Drive data (template list + HTML) so it doesn't outlive the session
		for (const k of Object.keys(localStorage))
			if (k.startsWith('tencert:templates') || k.startsWith('tencert:html:')) localStorage.removeItem(k);
		this.accessToken = null;
		this.user = null;
	}
}

function loadScript(src: string) {
	return new Promise<void>((resolve, reject) => {
		if (document.querySelector(`script[src="${src}"]`)) return resolve();
		const s = document.createElement('script');
		s.src = src;
		s.async = true;
		s.onload = () => resolve();
		s.onerror = () => reject(new Error('Failed to load Google script'));
		document.head.appendChild(s);
	});
}

export const auth = new Auth();
