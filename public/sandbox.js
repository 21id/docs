// Runs playground code. This page is framed with sandbox="allow-scripts allow-forms" (and its CSP says
// the same), so it has an opaque origin: no cookies, storage or DOM of the docs, and no network.
"use strict";
{
  // Runs inside the student's document. It must stay self-contained: it is serialised with toString().
  const shim = (parentOrigin) => {
    const boot = window.__boot;
    delete window.__boot;
    const send = (message) => window.parent.postMessage(message, parentOrigin);

    const format = (value, depth = 0) => {
      if (typeof value === "string") return depth ? JSON.stringify(value) : value;
      if (value instanceof Error) return `${value.name}: ${value.message}`;
      if (value instanceof Element) return `<${value.tagName.toLowerCase()}>`;
      try {
        return JSON.stringify(value, null, depth ? 0 : 2) ?? String(value);
      } catch {
        return String(value);
      }
    };
    let lines = 0;
    const print = (level, values) => {
      if (++lines > 500) return;
      send({ type: "playground:console", run: boot.run, level, text: values.map((v) => format(v)).join(" ").slice(0, 4000) });
    };
    for (const level of ["log", "info", "warn", "error"]) console[level] = (...values) => print(level, values);
    window.addEventListener("error", (event) => print("error", [event.message]));
    window.addEventListener("unhandledrejection", (event) => print("error", [event.reason]));
    window.alert = (message) => print("info", ["alert:", message]);

    // The parts of @21id/app a page uses, backed by the playground host.
    let launched;
    let theme = "light";
    const waiting = new Map();
    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || event.origin !== parentOrigin) return;
      const message = event.data;
      if (message?.type === "21id:launch") {
        theme = message.theme;
        document.documentElement.dataset.theme = theme;
        waiting.get("launch")?.({ data: message.data, theme, lang: message.lang, safeArea: message.safeArea });
      }
      if (message?.type === "playground:signin-result") {
        const done = waiting.get(message.id);
        waiting.delete(message.id);
        done?.(message);
      }
    });
    const launch = () =>
      (launched ??= new Promise((resolve) => {
        waiting.set("launch", resolve);
        send({ type: "21id:ready" });
      }));
    const close = () => send({ type: "21id:close" });
    const openLink = (url) => {
      const target = new URL(url, "https://playground.invalid/");
      if (target.protocol !== "https:") throw new Error("openLink accepts https links only");
      send({ type: "21id:open-link", url: target.href });
    };
    let requests = 0;
    const signIn = ({ scope = "openid profile" } = {}) =>
      new Promise((resolve, reject) => {
        const id = `signin-${++requests}`;
        waiting.set(id, (message) => (message.error ? reject(new Error(message.error)) : resolve(message.result)));
        send({ type: "playground:signin", id, scope: String(scope) });
      });

    const copy = (value) => (value === undefined ? null : JSON.parse(JSON.stringify(value)));
    const store = new Map();
    const alive = (key) => {
      const item = store.get(key);
      if (item && item.until < Date.now()) store.delete(key);
      return store.get(key);
    };
    const kv = {
      get: async (key) => copy(alive(key)?.value),
      set: async (key, value, { ttl } = {}) => void store.set(key, { value: copy(value), until: ttl ? Date.now() + ttl * 1000 : Infinity }),
      delete: async (key) => void store.delete(key),
      list: async ({ prefix = "", limit = 100, after = "" } = {}) => {
        const keys = [...store.keys()].filter((k) => alive(k) && k.startsWith(prefix) && k > after).sort();
        return { keys: keys.slice(0, limit), cursor: keys.length > limit ? keys[limit - 1] : null };
      },
    };

    let sqlite;
    const open = () =>
      (sqlite ??= window.initSqlJs({ wasmBinary: boot.wasm }).then((SQL) => new SQL.Database()));
    const run = (database, sql, params = []) => {
      const statement = database.prepare(sql);
      try {
        statement.bind(params);
        const rows = [];
        while (statement.step()) rows.push(statement.getAsObject());
        const changes = database.getRowsModified();
        const [last] = database.exec("SELECT last_insert_rowid()");
        return { rows, changes: rows.length ? 0 : changes, lastInsertRowid: last.values[0][0] };
      } finally {
        statement.free();
      }
    };
    const applied = new Set();
    const db = {
      query: async (sql, params) => run(await open(), sql, params),
      batch: async (statements) => {
        const database = await open();
        database.run("BEGIN");
        try {
          const results = statements.map((s) => run(database, s.sql, s.params));
          database.run("COMMIT");
          return results;
        } catch (error) {
          database.run("ROLLBACK");
          throw error;
        }
      },
      migrate: async (migrations) => {
        const database = await open();
        const done = [];
        for (const migration of migrations) {
          if (applied.has(migration.id)) continue;
          for (const sql of [migration.sql].flat()) database.exec(sql);
          applied.add(migration.id);
          done.push(migration.id);
        }
        return { applied: done };
      },
    };

    // The rest of the SDK, for the studio's preview of a whole app: the app's own server runs in
    // this frame and `connect().fetch` calls it directly.
    const student = { sub: "preview-student", nickname: "student", campus: "Preview", wave: "PREVIEW" };
    const connect = async () => {
      await launch();
      return {
        user: student,
        fetch: async (path, init) => {
          if (!window.__server) throw new Error("This app has no server");
          const url = new URL(path, "https://preview.invalid/");
          const headers = new Headers(init?.headers);
          headers.set("authorization", "Bearer 21mini_preview");
          return window.__server.fetch(new Request(url, { ...init, headers }));
        },
      };
    };
    const handleSession = async () => null;
    const session = async (request) => (request.headers.get("authorization") ? { token: "21mini_preview", user: student } : null);
    const secrets = {
      get: () => undefined,
      require: (name) => {
        throw new Error(`Secret ${name} is not available in the preview`);
      },
    };
    class RpcError extends Error {
      constructor(code, message, status) {
        super(message);
        Object.assign(this, { name: "RpcError", code, status });
      }
    }
    const unavailable = async () => {
      throw new RpcError("unavailable", "21ID and School 21 data are not available in the preview", 503);
    };
    const log = { info: console.log, warn: console.warn, error: console.error };

    window.__21id = { launch, theme: () => theme, close, openLink, signIn, db, kv, connect, handleSession, session, secrets, log, RpcError, api21: unavailable, school21: unavailable };
  };

  const inline = (code) => code.replace(/<\/(script|style)/gi, "<\\/$1");
  const moduleURL = (names) => `data:text/javascript,${encodeURIComponent(names.map((n) => `export const ${n}=window.__21id.${n};`).join(""))}`;

  const dataModule = (code) => `data:text/javascript,${encodeURIComponent(code)}`;

  /** The document a run writes. `js` may be a list of modules; `server` is a bundled server. */
  const compose = ({ html, css, js, server, theme }, parentOrigin) => {
    const imports = {
      "@21id/app/client": moduleURL(["launch", "theme", "close", "openLink", "signIn", "connect"]),
      "@21id/app/server": moduleURL(["db", "kv", "handleSession", "session", "secrets", "log", "RpcError", "api21", "school21"]),
    };
    const modules = [js].flat();
    const sql = /\bdb\b/.test(modules.join("") + (server ?? "")) ? `<script src="/vendor/sql-wasm.js"></script>` : "";
    const backend = server ? `<script type="module">import app from ${inline(JSON.stringify(dataModule(server)))}; window.__server = app;</script>\n` : "";
    return `<!doctype html><html data-theme="${theme === "dark" ? "dark" : "light"}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script type="importmap">${JSON.stringify({ imports })}</script>
<script>(${inline(shim.toString())})(${JSON.stringify(parentOrigin)})</script>${sql}
<style>${inline(css)}</style></head><body>${html}
${backend}${modules.map((code) => `<script type="module">${inline(code)}</script>`).join("")}</body></html>`;
  };

  if (typeof window !== "undefined" && window.parent !== window) {
    const origin = location.origin;
    window.addEventListener("message", function run(event) {
      if (event.source !== window.parent || event.origin !== origin || event.data?.type !== "playground:run") return;
      window.removeEventListener("message", run);
      window.__boot = { run: event.data.run, wasm: event.data.wasm };
      document.open();
      // Runs the reader's own playground code: sandboxed frame, message only from the same-origin parent.
      // nosemgrep: typescript.react.security.audit.react-unsanitized-method.react-unsanitized-method
      document.write(compose(event.data, origin));
      document.close();
    });
    window.parent.postMessage({ type: "playground:boot" }, origin);
  }
  if (typeof module !== "undefined") module.exports = { compose, shim };
}
