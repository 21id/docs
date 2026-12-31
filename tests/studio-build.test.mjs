// The studio's browser build: the archive it uploads must be what the host accepts, and
// esm.sh modules must stay pinned like with the CLI.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { after, test } from "node:test";
import * as esbuild from "esbuild-wasm";

// The sources import each other without extensions, as the bundler allows.
registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.\.?\/[^.]*$/.test(specifier) && context.parentURL?.includes("/app/lib/studio/") ? `${specifier}.ts` : specifier, context),
});
const { buildProject } = await import("../app/lib/studio/build.ts");
const { tarGz, untarGz } = await import("../app/lib/studio/tar.ts");

after(() => esbuild.stop());

const sdk = { client: readFileSync("app/lib/studio/sdk/client.ts", "utf8"), server: readFileSync("app/lib/studio/sdk/server.ts", "utf8") };
const files = (entries) => new Map(Object.entries(entries).map(([path, text]) => [path, new TextEncoder().encode(text)]));
const read = (data) => new TextDecoder().decode(data);
const project = (extra = {}) =>
  files({
    "21id.json": '{"slug":"demo","public":"public","server":"src/server.ts"}',
    "public/index.html": '<!doctype html><head><link rel="stylesheet" href="style.css"></head><body><img src="icon.svg"><script type="module" src="./main.ts"></script></body>',
    "public/style.css": "body { margin: 0 }",
    "public/icon.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
    "public/main.ts": 'import { connect } from "@21id/app/client";\nimport { n } from "https://esm.sh/n@1.0.0";\nconsole.log(n, connect);',
    "src/server.ts": 'import { handleSession } from "@21id/app/server";\nexport default { fetch: async (r: Request) => (await handleSession(r)) ?? new Response("ok") };',
    ".env": "KEY=<TOKEN>",
    ...extra,
  });
let answer = "export const n = 1;";
const requested = [];
const run = (input, more = {}) =>
  buildProject({ esbuild, files: input, appId: "app-1", sdk, fetch: async (url) => (requested.push(url), new Response(answer)), ...more });

test("the upload has the published page, bundles, manifest, source and lock", async () => {
  const result = await run(project());
  const archive = await untarGz(await tarGz(result.files));
  const names = [...archive.keys()];
  assert.equal(JSON.parse(read(archive.get("manifest.json"))).appId, "app-1");
  const script = names.find((name) => /^public\/main-\w+\.js$/.test(name));
  const style = names.find((name) => /^public\/style-\w+\.css$/.test(name));
  const page = read(archive.get("public/index.html"));
  assert.ok(page.includes(`src="/${script.slice(7)}"`) && page.includes(`href="/${style.slice(7)}"`), page);
  assert.ok(names.includes("public/icon.svg") && !names.includes("public/main.ts"));
  assert.ok(read(archive.get("server.js")).includes("TWENTYONE_RPC_URL"));
  assert.ok(names.includes("source/public/main.ts") && !names.some((name) => name.includes(".env")));
  assert.match(read(archive.get("source/21id.lock.json")), /"https:\/\/esm\.sh\/n@1\.0\.0": "sha256-/);

  // The host of the serverless repository, when it is checked out beside the docs, reads it.
  if (existsSync("../serverless/packages/host/src/tar.ts")) {
    const script = 'import { readArchive } from "../serverless/packages/host/src/tar.ts"; console.log(JSON.stringify([...readArchive(await Bun.stdin.bytes()).keys()]))';
    const accepted = execFileSync("bun", ["-e", script], { input: await tarGz(result.files), encoding: "utf8" });
    assert.deepEqual(JSON.parse(accepted), names);
  }

  // A module that changed under the same address stops the build.
  answer = "export const n = 2;";
  await assert.rejects(run(result.source), /no longer matches/);
  answer = "export const n = 1;";
});

test("foreign, bare and unpinned imports and own build commands are refused", async () => {
  for (const [line, message] of [
    ['import x from "lodash";', /not available/],
    ['import x from "https://evil.example/x.js";', /only https:\/\/esm\.sh/],
    ['import x from "https://esm.sh/lodash";', /no exact version/],
  ])
    await assert.rejects(run(project({ "public/main.ts": `${line} console.log(x)` })), message);
  await assert.rejects(run(project({ "21id.json": '{"public":"dist","build":"vite build"}' })), /own build command/);
});

test("the preview is one document: inlined images, SDK left to the sandbox", async () => {
  const { preview } = await run(project(), { preview: true });
  assert.match(preview.html, /<img src="data:image\/svg\+xml;base64,/);
  assert.ok(!preview.html.includes("<script"));
  assert.match(preview.js[0], /from "@21id\/app\/client"/);
  assert.match(preview.server, /from "@21id\/app\/server"/);
  assert.match(preview.css, /margin/);
});

test("the starter app builds", { skip: !existsSync("../serverless/examples/starter") && "serverless is not checked out" }, async () => {
  const root = "../serverless/examples/starter";
  const input = new Map(
    readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((path) => !path.startsWith("node_modules") && statSync(join(root, path)).isFile())
      .map((path) => [path, new Uint8Array(readFileSync(join(root, path)))]),
  );
  const result = await run(input);
  assert.ok(result.files.some((file) => file.path === "server.js"));
});

test("pages are read as markup: comments, odd spacing and text inside scripts are not tags", async () => {
  const html = [
    "<!doctype html><head>",
    '<!-- <script src="removed.ts"></script> <link rel="stylesheet" href="removed.css"> -->',
    "<style>p::after{content:'<img src=icon.svg>'}</style >",
    '<link href=style.css rel="stylesheet" data-note="a > b">',
    "</head><body>",
    '<img data-note="<script src=removed.ts></script>" src="icon.svg">',
    '<textarea><script src="removed.ts"></script></textarea>',
    "<STYLE media=all>b{}</STYLE >",
    '<script src = "./main.ts" ></script >',
    "</body>",
  ].join("\n");
  const input = { esbuild, appId: "a", sdk, fetch: async () => new Response("export const n = 1;") };
  const published = await buildProject({ ...input, files: project({ "public/index.html": html }) });
  const page = read(published.files.find((file) => file.path === "public/index.html").data);
  assert.match(page, /<script type="module" src = "\/main-\w+\.js" ><\/script >/);
  assert.match(page, /<link href=\/style-\w+\.css rel="stylesheet"/);
  assert.ok(page.includes('<!-- <script src="removed.ts"></script>'));
  assert.ok(page.includes('data-note="<script src=removed.ts></script>"'));
  const { preview } = await buildProject({ ...input, preview: true, files: project({ "public/index.html": html }) });
  assert.match(preview.css, /b\{\}/);
  assert.match(preview.css, /content:'<img src=icon\.svg>'/);
  assert.doesNotMatch(preview.html, /<style|main\.ts/i);
  assert.match(preview.html, /src="data:image\/svg\+xml;base64,/);
  assert.equal(preview.js.length, 1);
});
