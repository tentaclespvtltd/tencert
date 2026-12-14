declare namespace google.accounts.id {
	function initialize(config: {
		client_id: string;
		callback: (response: { credential: string }) => void;
	}): void;
	function renderButton(
		el: HTMLElement,
		options: { theme?: 'outline' | 'filled_blue' | 'filled_black'; size?: 'large' | 'medium' | 'small';
			width?: number;
			shape?: 'rectangular' | 'pill';
			text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
			logo_alignment?: 'left' | 'center';
		}
	): void;
	function disableAutoSelect(): void;
}

declare namespace google.accounts.oauth2 {
	interface TokenResponse {
		access_token: string;
		expires_in: string;
		scope: string;
		error?: string;
		error_description?: string;
	}
	interface TokenClient {
		requestAccessToken(overrides?: { prompt?: string; login_hint?: string }): void;
	}
	function initTokenClient(config: {
		client_id: string;
		scope: string;
		callback: (response: TokenResponse) => void;
		error_callback?: (error: { type: string; message?: string }) => void;
	}): TokenClient;
	function revoke(token: string, done?: () => void): void;
}
