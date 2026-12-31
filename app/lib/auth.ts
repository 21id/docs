// The studio sign-in of this tab. The access token lives in this module's memory only:
// reloading or signing out forgets it.
import { authorize } from "../console/oauth.js";
import type { Config } from "./config";

export const STUDIO_SCOPE = "openid profile apps:manage";

export interface Session {
  accessToken: string;
  name: string;
  revoke: () => void;
}

let session: Session | null = null;
const listeners = new Set<() => void>();
const set = (next: Session | null) => {
  session = next;
  for (const listener of listeners) listener();
};

export const getSession = () => session;
export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const signOut = () => {
  session?.revoke();
  set(null);
};

/** Must be called straight from a click, so the sign-in tab is not blocked. */
export async function signIn(config: Config, { fresh = false } = {}): Promise<void> {
  const { accessToken, claims } = await authorize({
    issuer: config.issuer,
    clientId: config.clientId,
    redirectUri: `${location.origin}/callback.html`,
    scope: STUDIO_SCOPE,
    // An old browser session would keep the old sign-in time: ask to prove it again.
    ...(fresh && { extra: { prompt: "login" } }),
  });
  set({
    accessToken,
    name: String(claims.nickname ?? claims.preferred_username ?? claims.login ?? claims.name ?? claims.sub),
    revoke: () =>
      void fetch(`${config.issuer}/oauth2/revoke`, {
        method: "POST",
        credentials: "omit",
        keepalive: true,
        body: new URLSearchParams({ client_id: config.clientId, token: accessToken }),
      }).catch(() => {}),
  });
}
