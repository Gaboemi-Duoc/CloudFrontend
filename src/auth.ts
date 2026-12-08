import type { AuthProviderProps } from "react-oidc-context";
import { WebStorageStateStore } from "oidc-client-ts";

const authority = import.meta.env.VITE_COGNITO_AUTHORITY;
const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
const redirectUri = window.location.origin; 
const logoutUri = window.location.origin;

if (!authority || !clientId) {
	console.warn(
		"[auth] Missing Cognito env vars. Copy .env.example to .env.local and fill them in.",
	);
}

export const oidcConfig: AuthProviderProps = {
	authority,
	client_id: clientId,
	redirect_uri: redirectUri,
	post_logout_redirect_uri: logoutUri,
	response_type: "code",
	scope: "openid email",
	automaticSilentRenew: true,
	userStore: new WebStorageStateStore({ store: window.localStorage }),

	onSigninCallback: () => {
		window.history.replaceState(
			{},
			document.title,
			window.location.pathname
		);
	},
};

export function cognitoLogoutUrl(): string {
	const region = authority?.split(".")[1] ?? "us-east-1";
	const domain = import.meta.env.VITE_COGNITO_HOSTED_UI_DOMAIN ?? "";
	if (!domain) return redirectUri;
	const params = new URLSearchParams({
		client_id: clientId,
		logout_uri: logoutUri,
	});
	return `https://${domain}.auth.${region}.amazoncognito.com/logout?${params.toString()}`;
}