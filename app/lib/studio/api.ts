// The two APIs the studio calls with the tab's token: apps on the portal (`/api/v1`) and
// versions on the deploy host.
import { getSession } from "../auth";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** The token expired, or the action needs a recent sign-in: the student signs in again. */
export const needsSignIn = (error: unknown) =>
  error instanceof ApiError && (error.status === 401 || error.code === "recent_sign_in_required");

export async function send(url: string, init: Omit<RequestInit, "body"> & { body?: unknown } = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${getSession()?.accessToken ?? ""}`);
  let body = init.body as BodyInit | undefined;
  if (init.body !== undefined && !(init.body instanceof FormData) && !(init.body instanceof Uint8Array)) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }
  const response = await fetch(url, { ...init, headers, body, credentials: "omit", redirect: "error", cache: "no-store" });
  if (response.ok) return response;
  // The portal answers {code, message} or {detail}; the deploy host {error: {code, message}}.
  const answer = await response.json().catch(() => ({}));
  const error = answer.error ?? answer;
  const message = error.message ?? (typeof error.detail === "string" ? error.detail : `HTTP ${response.status}`);
  throw new ApiError(response.status, error.code ?? "http_error", message);
}

export async function json<T>(url: string, init?: Parameters<typeof send>[1]): Promise<T> {
  const response = await send(url, init);
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

export interface App {
  id: string;
  name: string;
  status: string;
  description?: string;
  url?: string;
  domain?: string;
  redirect_uri?: string;
  privacy_url?: string;
  tos_url?: string;
  scopes: string[];
  scope_reasons?: Record<string, string>;
  client_type?: string;
  device_flow?: boolean;
  hosting?: boolean;
  subdomain?: string;
  review_reason?: string;
  icon_url: string;
  mini?: { source: string; url?: string; slug?: string; status: string };
}

export interface MiniContent {
  source: "external" | "hosted";
  url: string;
  slug: string;
  scopes: string[];
  scope_reasons?: Record<string, string>;
}

export interface MiniSettings {
  mini: (MiniContent & { status: string; review_reason: string; change: MiniContent | null }) | null;
  available_scopes: { id: string; title: string; description: string; locked: boolean }[];
  hosting_domain: string;
  hosts_on: string;
}

export interface Version {
  version: number;
  created_at: string;
  size: number;
  active: boolean;
  source: boolean;
}

export interface LogEntry {
  seq: number;
  at: string;
  level: string;
  message: string;
}

export interface Key {
  id: string;
  mode: string;
  prefix: string;
  created_at: string;
  revoked_at?: string | null;
}

export interface Bases {
  /** `<portal>/api/v1/apps` */
  apps: string;
  /** `<deploy host>/v1/apps` */
  deploy: string;
}
