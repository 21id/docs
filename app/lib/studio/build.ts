// `21id build` in the browser: the same resolution rules, lock file, limits and archive
// layout, with esbuild instead of Bun. It only transforms text; nothing is evaluated.
import type { BuildOptions, Loader, Plugin, build as esbuildBuild } from "esbuild-wasm";
import { elements, splice, type Attribute, type Element } from "./html";
import type { ArchiveFile } from "./tar";

export const ESM = "https://esm.sh";
export const LIMITS = {
  archive: 25 * 1024 * 1024,
  static: 20 * 1024 * 1024,
  files: 500,
  server: 2 * 1024 * 1024,
  source: 5 * 1024 * 1024,
  sourceFiles: 500,
};
const CONFIG = "21id.json";
const LOCK = "21id.lock.json";
const PINNED = /^\/(?:@[\w.-]+\/)?[\w.-]+@\d+\.\d+\.\d+(?:[-+][\w.+-]+)?(?:[/?&]|$)/;
/** Hidden files, installs, builds, raw material and keys are never part of a project. */
const NOT_SOURCE = /(^|\/)(\.|(node_modules|dist|temp-[^/]*)(\/|$))|\.(pem|key)$/;
const LOADERS: Record<string, Loader> = { ts: "ts", tsx: "tsx", js: "js", jsx: "jsx", mjs: "js", json: "json", css: "css" };
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export class BuildError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "BuildError";
    this.code = code;
  }
}

export interface BuildInput {
  esbuild: { build: typeof esbuildBuild };
  /** Project files by path, as under `source/` of a deployment. */
  files: Map<string, Uint8Array>;
  appId: string;
  /** Used when the project carries no `vendor/21id-app`. */
  sdk: { client: string; server: string };
  fetch: (url: string) => Promise<Response>;
  /** Build for the sandbox: the SDK stays an import and assets are inlined. */
  preview?: boolean;
}

export interface Preview {
  html: string;
  css: string;
  /** Each a module of its own, run in order. */
  js: string[];
  server: string | null;
}

export interface BuildResult {
  /** The whole upload: manifest.json, public/**, server.js and source/**. */
  files: ArchiveFile[];
  preview: Preview | null;
  /** The project files, with the lock file of this build. */
  source: Map<string, Uint8Array>;
}

interface Config {
  public: string;
  server?: string;
  build?: string;
  schedules?: unknown[];
}

export function readConfig(files: Map<string, Uint8Array>): Config {
  const raw = files.get(CONFIG);
  if (!raw) throw new BuildError("no_project", `No ${CONFIG} in the project`);
  let config: Config;
  try {
    config = JSON.parse(decoder.decode(raw));
  } catch {
    throw new BuildError("invalid_config", `${CONFIG} is not valid JSON`);
  }
  const inside = (path: unknown) => typeof path === "string" && !path.startsWith("/") && !path.split("/").includes("..");
  if (!inside(config.public)) throw new BuildError("invalid_config", `${CONFIG}: "public" (the static folder) is required`);
  if (config.server && !inside(config.server)) throw new BuildError("invalid_config", `${CONFIG}: "server" must be inside the project`);
  return { ...config, public: clean(config.public), server: config.server && clean(config.server) };
}

const clean = (path: string) => path.replace(/^(\.\/)+/, "").replace(/\/+$/, "");
const extension = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();

async function integrity(body: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(body)));
  return `sha256-${btoa(String.fromCharCode(...hash))}`;
}

/** Downloads from esm.sh, each module pinned by hash in the lock file like the CLI does. */
function esmLock(input: BuildInput) {
  let locked: Record<string, string> = {};
  const raw = input.files.get(LOCK);
  if (raw) {
    try {
      locked = JSON.parse(decoder.decode(raw)).modules;
      if (!locked) throw new Error();
    } catch {
      throw new BuildError("lock_invalid", `${LOCK} is damaged`);
    }
  }
  const used = new Map<string, string>();
  const pending = new Map<string, Promise<{ url: string; body: string }>>();
  const read = async (url: string) => {
    const response = await input.fetch(url).catch(() => {
      throw new BuildError("esm_unreachable", `Cannot download ${url}`);
    });
    if (!response.ok) throw new BuildError("esm_not_found", `${url} answered ${response.status}`);
    const final = response.url || url;
    if (new URL(final).origin !== ESM) throw new BuildError("esm_redirect", `${url} redirected outside ${ESM}`);
    const module = { url: final, body: await response.text() };
    const hash = await integrity(module.body);
    if (locked[url] && locked[url] !== hash) throw new BuildError("lock_mismatch", `${url} no longer matches ${LOCK}`);
    used.set(url, hash);
    return module;
  };
  return {
    load(url: string) {
      let module = pending.get(url);
      if (!module) pending.set(url, (module = read(url)));
      return module;
    },
    /** The new lock file, or null when the project needs none. */
    text() {
      if (!used.size && !raw) return null;
      const modules = Object.fromEntries([...used].sort(([a], [b]) => (a < b ? -1 : 1)));
      return JSON.stringify({ version: 1, modules }, null, 2) + "\n";
    },
  };
}

/** A relative or root path inside the project, completed the way bundlers do. */
function find(files: Map<string, Uint8Array>, path: string) {
  const tries = ["", ".ts", ".tsx", ".js", ".jsx", ".json", "/index.ts", "/index.js"];
  return tries.map((end) => path + end).find((candidate) => files.has(candidate));
}

const join = (from: string, path: string) => decodeURIComponent(new URL(path, `https://p.invalid/${from}`).pathname.slice(1));

function plugin(input: BuildInput, config: Config, lock: ReturnType<typeof esmLock>, fail: (error: unknown) => never): Plugin {
  const { files } = input;
  return {
    name: "21id",
    setup(build) {
      build.onResolve({ filter: /.*/ }, async ({ path, importer, namespace, kind }) => {
        if (kind === "entry-point") return { path, namespace: "app" };
        const css = kind === "url-token" || kind === "import-rule";
        if (namespace === "esm") {
          if (path.startsWith("node:")) return { path, external: true };
          const url = new URL(path, (await lock.load(importer)).url);
          if (!/^([./]|https?:)/.test(path) || url.origin !== ESM)
            fail(new BuildError("foreign_import", `${importer} imports "${path}" from outside ${ESM}`));
          return { path: url.href, namespace: "esm" };
        }
        if (path.startsWith(`${ESM}/`)) {
          if (!PINNED.test(path.slice(ESM.length)))
            fail(new BuildError("version_required", `"${path}" has no exact version: write ${ESM}/<name>@<x.y.z>`));
          return { path, namespace: "esm" };
        }
        if (/^(https?:|data:|\/\/|#)/.test(path)) {
          if (css) return { path, external: true };
          fail(new BuildError("foreign_import", `"${path}": only ${ESM} imports are supported`));
        }
        const sdk = /^@21id\/app\/(client|server)$/.exec(path)?.[1];
        if (sdk) {
          if (input.preview) return { path, external: true };
          const vendored = `vendor/21id-app/src/${sdk}.ts`;
          return files.has(vendored) ? { path: vendored, namespace: "app" } : { path: sdk, namespace: "sdk" };
        }
        if (/^(node|bun):/.test(path)) return { path, external: true };
        const relative = path.startsWith(".") || (css && !path.startsWith("/"));
        if (!relative && !path.startsWith("/"))
          fail(new BuildError("bare_import", `"${path}" imported by ${importer} is not available: import it as ${ESM}/${path}@<version>`));
        const bare = path.replace(/[?#].*$/, "");
        const found = find(files, bare.startsWith("/") ? `${config.public}${bare}` : join(importer, bare));
        if (!found) fail(new BuildError("missing_file", `"${path}" imported by ${importer} does not exist`));
        return { path: found!, namespace: "app" };
      });
      build.onLoad({ filter: /.*/, namespace: "app" }, ({ path }) => {
        const contents = files.get(path);
        if (!contents) fail(new BuildError("missing_file", `"${path}" does not exist`));
        return { contents: contents!, loader: LOADERS[extension(path)] ?? (input.preview ? "dataurl" : "file") };
      });
      build.onLoad({ filter: /.*/, namespace: "sdk" }, ({ path }) => ({ contents: input.sdk[path as "client" | "server"], loader: "ts" }));
      build.onLoad({ filter: /.*/, namespace: "esm" }, async ({ path }) => {
        try {
          return { contents: (await lock.load(path)).body, loader: "js" };
        } catch (error) {
          return fail(error);
        }
      });
    },
  };
}

/** Local scripts and stylesheets of a page, the entry points the CLI compiles. */
function references(html: string, page: string, prefix: string) {
  const found: { element: Element; ref: Attribute; file: string; style: boolean }[] = [];
  for (const element of elements(html)) {
    const style = element.name === "link" && /(^|\s)stylesheet(\s|$)/i.test(element.attributes.get("rel")?.value ?? "");
    if (!style && !(element.name === "script" && !element.text.trim())) continue;
    const ref = element.attributes.get(style ? "href" : "src");
    if (!ref?.value || /^([a-z][\w+.-]*:|\/\/|#)/i.test(ref.value)) continue;
    const path = ref.value.replace(/[?#].*$/, "");
    const file = path.startsWith("/") ? prefix + path.slice(1) : join(page, path);
    found.push({ element, ref, file, style });
  }
  return found;
}

export async function buildProject(input: BuildInput): Promise<BuildResult> {
  const { files } = input;
  const config = readConfig(files);
  if (config.build) throw new BuildError("own_build", `This project has its own build command (${config.build}): deploy it with "21id deploy"`);
  const prefix = `${config.public}/`;
  const assets = [...files.keys()].filter((path) => path.startsWith(prefix) && !/(^|\/)(\.|node_modules\/)/.test(path)).sort();
  if (!assets.length) throw new BuildError("no_public", `The static folder "${config.public}" is empty`);
  const server = config.server;
  if (server && !files.has(server)) throw new BuildError("no_server", `The server file "${server}" does not exist`);

  const lock = esmLock(input);
  let failure: unknown;
  const fail = (error: unknown): never => {
    failure ??= error;
    throw error;
  };
  const bundle = async (options: BuildOptions) => {
    try {
      return await input.esbuild.build({ ...options, bundle: true, format: "esm", write: false, logLevel: "silent", absWorkingDir: "/", plugins: [plugin(input, config, lock, fail)] });
    } catch (error) {
      throw failure ?? new BuildError("build_failed", (error as Error).message);
    }
  };

  const output = new Map<string, Uint8Array>();
  const pages = assets.filter((path) => path.endsWith(".html"));
  const texts = new Map(pages.map((path) => [path, decoder.decode(files.get(path))]));
  const refs = new Map(pages.map((page) => [page, references(texts.get(page)!, page, prefix)] as const));
  const entries = [...new Set([...refs.values()].flat().map((r) => r.file))];
  for (const entry of entries) if (!files.has(entry)) throw new BuildError("missing_file", `A page refers to "${entry}", which does not exist`);

  /** Entry file -> its built script or stylesheet, and the stylesheet its script imports. */
  const built = new Map<string, { path: string; css?: string }>();
  if (entries.length) {
    const result = await bundle({
      entryPoints: entries.map((file) => ({ in: file, out: file.slice(prefix.length).replace(/\.[^.]*$/, "") })),
      outdir: "/out",
      entryNames: "[dir]/[name]-[hash]",
      publicPath: "/",
      platform: "browser",
      minify: !input.preview,
      metafile: true,
    });
    for (const file of result.outputFiles!) output.set(file.path.slice("/out/".length), file.contents);
    for (const [path, meta] of Object.entries(result.metafile!.outputs)) {
      const entry = meta.entryPoint?.replace(/^app:/, "");
      if (entry) built.set(entry, { path: path.slice("out/".length), css: meta.cssBundle?.slice("out/".length) });
    }
  }

  let serverBytes: Uint8Array | null = null;
  if (server) {
    const result = await bundle({ entryPoints: [server], platform: "node", outdir: "/out" });
    if (result.outputFiles!.length !== 1) throw new BuildError("build_failed", "The server must bundle into one file (no asset imports)");
    serverBytes = result.outputFiles![0]!.contents;
  }

  const lockText = lock.text();
  const source = new Map(files);
  if (lockText) source.set(LOCK, encoder.encode(lockText));

  if (input.preview) {
    return { files: [], source, preview: preview(input, prefix, texts, refs, built, output, serverBytes) };
  }

  // Published: assets as they are (sources are compiled, not copied), rewritten pages, bundles.
  const published = new Map<string, Uint8Array>();
  for (const path of assets) if (!/\.(tsx?|jsx|html)$/.test(path)) published.set(path.slice(prefix.length), files.get(path)!);
  for (const [name, body] of output) published.set(name, body);
  for (const page of pages) {
    const edits: [number, number, string][] = [];
    const styles: string[] = [];
    for (const { element, ref, file, style } of refs.get(page)!) {
      const out = built.get(file)!;
      edits.push([ref.from, ref.to, `/${out.path}`]);
      const after = element.start + "<script".length;
      if (!style && !element.attributes.has("type")) edits.push([after, after, ' type="module"']);
      if (out.css) styles.push(`<link rel="stylesheet" href="/${out.css}">`);
    }
    let html = splice(texts.get(page)!, edits);
    if (styles.length) html = html.includes("</head>") ? html.replace("</head>", () => `${styles.join("")}</head>`) : styles.join("") + html;
    published.set(page.slice(prefix.length), encoder.encode(html));
  }

  const manifest = encoder.encode(JSON.stringify({ appId: input.appId, schedules: config.schedules }));
  const upload: ArchiveFile[] = [{ path: "manifest.json", data: manifest }];
  let staticBytes = 0;
  for (const [name, data] of [...published].sort(([a], [b]) => (a < b ? -1 : 1))) {
    staticBytes += data.length;
    upload.push({ path: `public/${name}`, data });
  }
  if (serverBytes) upload.push({ path: "server.js", data: serverBytes });
  if (published.size > LIMITS.files) throw new BuildError("too_large", `${published.size} static files; the limit is ${LIMITS.files}`);
  if (staticBytes > LIMITS.static) throw new BuildError("too_large", "Static files are over 20 MB");
  if (serverBytes && serverBytes.length > LIMITS.server) throw new BuildError("too_large", "The server bundle is over 2 MB");

  let sourceBytes = 0;
  const kept = [...source.keys()].filter((path) => !NOT_SOURCE.test(path)).sort();
  for (const path of kept) {
    sourceBytes += source.get(path)!.length;
    upload.push({ path: `source/${path}`, data: source.get(path)! });
  }
  if (sourceBytes > LIMITS.source || kept.length > LIMITS.sourceFiles) throw new BuildError("too_large", "The source is over 5 MB or 500 files");
  return { files: upload, source, preview: null };
}

/** One document for the playground sandbox, which has no network: everything is inlined. */
function preview(
  input: BuildInput,
  prefix: string,
  texts: Map<string, string>,
  refs: Map<string, { element: Element; file: string }[]>,
  built: Map<string, { path: string; css?: string }>,
  output: Map<string, Uint8Array>,
  server: Uint8Array | null,
): Preview {
  const page = `${prefix}index.html`;
  const source = texts.get(page);
  if (source === undefined) throw new BuildError("no_page", `The preview needs ${page}`);
  const css: string[] = [];
  const js: string[] = [];
  const edits: [number, number, string][] = [];
  for (const { element, file } of refs.get(page)!) {
    const out = built.get(file)!;
    for (const name of [out.path, out.css])
      if (name) (name.endsWith(".css") ? css : js).push(decoder.decode(output.get(name)));
    edits.push([element.start, element.end, ""]);
  }
  const all = elements(source);
  for (const element of all) {
    if (element.name === "style") {
      css.push(element.text);
      edits.push([element.start, element.end, ""]);
      continue;
    }
    // Images of the page itself: the frame cannot load them, so they travel as data: URLs.
    const src = element.attributes.get("src");
    if (!src?.value || /^([a-z]+:|\/\/)/i.test(src.value) || refs.get(page)!.some((r) => r.element.start === element.start)) continue;
    const data = input.files.get(src.value.startsWith("/") ? prefix + src.value.slice(1) : join(page, src.value));
    if (!data) continue;
    const type = extension(src.value) === "svg" ? "image/svg+xml" : `image/${extension(src.value)}`;
    let binary = "";
    for (const byte of data) binary += String.fromCharCode(byte);
    edits.push([src.from, src.to, `data:${type};base64,${btoa(binary)}`]);
  }
  // Only what stands inside <body>, when the page has one.
  const body = all.find((element) => element.name === "body");
  const closing = source.toLowerCase().lastIndexOf("</body>");
  const html = body && closing >= body.open ? splice(source, edits, body.open, closing) : splice(source, edits);
  return { html, css: css.join("\n"), js, server: server && decoder.decode(server) };
}
