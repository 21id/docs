// What the playground host accepts from its sandboxed frame. The frame runs untrusted code:
// only its own window with the opaque origin is heard, and only these shapes.

export type FrameMessage =
  | { type: "boot" | "ready" | "refresh" | "close" }
  | { type: "open-link"; url: string }
  | { type: "console"; level: "log" | "info" | "warn" | "error"; text: string }
  | { type: "signin"; id: string; scopes: string[] };

const LEVELS = ["log", "info", "warn", "error"] as const;
export const SCOPES = ["openid", "profile", "s21:campus", "email", "phone", "telegram", "contacts:read", "communities:read", "card:read", "school:read", "offline_access", "directory:read", "messages:send"];

export function readMessage(
  event: { source: unknown; origin: string; data: unknown },
  frame: unknown,
  run: string,
): FrameMessage | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return null;
  switch (data.type) {
    case "playground:boot":
      return { type: "boot" };
    case "21id:ready":
      return { type: "ready" };
    case "21id:refresh-launch":
      return { type: "refresh" };
    case "21id:close":
      return { type: "close" };
    case "21id:open-link": {
      if (typeof data.url !== "string" || data.url.length > 2048) return null;
      try {
        const url = new URL(data.url);
        return url.protocol === "https:" ? { type: "open-link", url: url.href } : null;
      } catch {
        return null;
      }
    }
    case "playground:console": {
      const level = LEVELS.find((item) => item === data.level);
      if (data.run !== run || !level || typeof data.text !== "string") return null;
      return { type: "console", level, text: data.text.slice(0, 4000) };
    }
    case "playground:signin": {
      if (typeof data.id !== "string" || typeof data.scope !== "string") return null;
      const asked = data.scope.split(/\s+/);
      return { type: "signin", id: data.id, scopes: SCOPES.filter((s) => s === "openid" || s === "profile" || asked.includes(s)) };
    }
    default:
      return null;
  }
}
