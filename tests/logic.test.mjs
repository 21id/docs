// Edge and refusal cases of the studio, the playground, the sign-in and the Node.js sample.
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { registerHooks } from "node:module";
import { after, test } from "node:test";
import * as esbuild from "esbuild-wasm";
import { authorize } from "../app/console/oauth.js";
import { claimsFor, fakeLaunchData, student } from "../app/lib/playground/launch.ts";
import { readMessage } from "../app/lib/playground/protocol.ts";
import { decodeCode } from "../app/lib/playground/share.ts";
import { verifyLaunch } from "../snippets/verify.mjs";

registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.\.?\/[^.]*$/.test(specifier) && context.parentURL?.includes("/app/lib/studio/") ? `${specifier}.ts` : specifier, context),
});
const { buildProject, readConfig } = await import("../app/lib/studio/build.ts");
const { tarGz, untarGz } = await import("../app/lib/studio/tar.ts");
after(() => esbuild.stop());

const bytes = (text) => new TextEncoder().encode(text);
const files = (entries) => new Map(Object.entries(entries).map(([path, text]) => [path, bytes(text)]));

test("playground messages: every accepted shape, and near misses refused", () => {
  const frame = {};
  const read = (data) => readMessage({ source: frame, origin: "null", data }, frame, "r");
  for (const [type, short] of [["playground:boot", "boot"], ["21id:ready", "ready"], ["21id:refresh-launch", "refresh"]]) assert.deepEqual(read({ type }), { type: short });
  assert.deepEqual(read({ type: "21id:open-link", url: "https://a.example" }), { type: "open-link", url: "https://a.example/" });
  for (const url of ["https://" , `https://a.example/${"x".repeat(2048)}`]) assert.equal(read({ type: "21id:open-link", url }), null);
  assert.equal(read({ type: "playground:console", run: "r", level: "warn", text: "y".repeat(5000) }).text.length, 4000);
  for (const bad of [{ level: "trace", text: "" }, { level: "log", text: 1 }]) assert.equal(read({ type: "playground:console", run: "r", ...bad }), null);
  for (const bad of [{ id: 1, scope: "" }, { id: "1" }]) assert.equal(read({ type: "playground:signin", ...bad }), null);
});

test("playground launch data is marked as made up and cannot verify", () => {
  const [, body, signature] = fakeLaunchData("ru").split(".");
  const claims = JSON.parse(Buffer.from(body, "base64url"));
  assert.deepEqual([claims.sandbox, claims.lang, claims.sub, claims.exp - claims.iat], [true, "ru", student.sub, 300]);
  assert.equal(signature, "not-a-real-signature");
  assert.deepEqual(claimsFor(["phone", "nope"]), { phone_number: student.phone_number });
});

test("a shared link of another shape or too long is ignored", async () => {
  const pack = async (value) => Buffer.from(await new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()).toString("base64url");
  for (const value of [{}, ["a", "b"], ["a", "b", 1]]) assert.equal(await decodeCode(await pack(value)), null);
  assert.equal(await decodeCode("A".repeat(200_001)), null);
});

test("long paths survive the archive, and a path that cannot fit is refused", async () => {
  const long = `${"d".repeat(60)}/${"e".repeat(60)}/file.txt`;
  const back = await untarGz(await tarGz([{ path: long, data: bytes("x") }, { path: "empty", data: bytes("") }]));
  assert.deepEqual([...back.keys()], [long, "empty"]);
  assert.throws(() => tarGz([{ path: "n".repeat(101), data: bytes("") }]), /too long/);
});

test("a project cannot point outside itself", () => {
  const code = (entries) => {
    try {
      readConfig(files(entries));
      return "ok";
    } catch (error) {
      return error.code;
    }
  };
  assert.equal(code({}), "no_project");
  assert.equal(code({ "21id.json": "{" }), "invalid_config");
  for (const config of [{}, { public: "/etc" }, { public: "../x" }, { public: "public", server: "a/../../b" }])
    assert.equal(code({ "21id.json": JSON.stringify(config) }), "invalid_config");
  assert.equal(code({ "21id.json": '{"public":"./public/"}' }), "ok");
});

test("the browser build refuses unpinned, foreign, unreachable and changed modules", async () => {
  const build = async (main, fetch, extra = {}) =>
    buildProject({
      esbuild,
      appId: "a",
      sdk: { client: "", server: "" },
      fetch,
      files: files({ "21id.json": '{"public":"public"}', "public/index.html": '<head></head><script type="module" src="./main.ts"></script>', "public/main.ts": main, ...extra }),
    }).then(() => "ok", (error) => error.code);
  const module = async () => new Response("export default 1;");
  const use = (url) => `import x from "${url}"; console.log(x);`;
  const url = "https://esm.sh/n@1.0.0";
  assert.equal(await build(use("https://esm.sh/n"), module), "version_required");
  assert.equal(await build(use(url), async () => Promise.reject(new Error("offline"))), "esm_unreachable");
  assert.equal(await build(use(url), async () => new Response("", { status: 404 })), "esm_not_found");
  assert.equal(await build(use(url), async () => new Response('export * from "https://evil.example/x.js"')), "foreign_import");
  assert.equal(await build(use(url), module, { "21id.lock.json": "{}" }), "lock_invalid");
  assert.equal(await build(use(url), module, { "21id.lock.json": JSON.stringify({ modules: { [url]: "sha256-other" } }) }), "lock_mismatch");
});

test("sign-in refuses a blocked popup, an error, another issuer and a bad ID token", async () => {
  const issuer = "https://issuer.example";
  const options = { issuer, clientId: "c", redirectUri: "https://docs.example/callback.html", scope: "openid" };
  globalThis.window = { open: () => null };
  await assert.rejects(authorize(options), /popup_blocked/);

  const attempt = async ({ answer = "code=1", status = 200, token = {}, claims, info = 200 }) => {
    let nonce;
    globalThis.window = {
      open: () => ({
        location: {
          replace(href) {
            const query = new URL(href).searchParams;
            nonce = query.get("nonce");
            const channel = new BroadcastChannel("21id-docs-oauth");
            channel.postMessage(`?${answer}&state=${query.get("state")}`);
            channel.close();
          },
        },
      }),
    };
    globalThis.fetch = async (url) => {
      if (String(url).endsWith("/userinfo")) return Response.json({}, { status: info });
      const id = claims && `x.${Buffer.from(JSON.stringify({ nonce, iss: `${issuer}/`, aud: "c", exp: Date.now() / 1000 + 60, sub: "1", ...claims })).toString("base64url")}.x`;
      return Response.json({ access_token: "t", ...(id && { id_token: id }), ...token }, { status });
    };
    return authorize(options).then((result) => result.claims.sub, (error) => error.message);
  };
  const real = globalThis.fetch;
  try {
    assert.equal(await attempt({ claims: {} }), "1");
    assert.equal(await attempt({ answer: "error=access_denied" }), "access_denied");
    assert.equal(await attempt({ answer: "code=1&iss=https://other.example" }), "issuer_mismatch");
    assert.equal(await attempt({ status: 400, token: { error: "invalid_grant" } }), "invalid_grant");
    assert.equal(await attempt({ status: 400 }), "token_exchange_failed");
    for (const claims of [{ nonce: "replayed" }, { iss: "https://other.example" }, { aud: "other" }, { exp: 1 }])
      assert.equal(await attempt({ claims }), "invalid_id_token");
    assert.equal(await attempt({}), "invalid_userinfo");
    assert.equal(await attempt({ info: 401 }), "invalid_userinfo");
  } finally {
    globalThis.fetch = real;
  }
});

test("the Node.js sample fetches keys once, again for a rotated one, and refuses other headers", async () => {
  const pairs = ["a", "b"].map((kid) => ({ kid, ...generateKeyPairSync("ed25519") }));
  const enc = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = 1_800_000_000;
  const data = (pair, header = {}) => {
    const input = `${enc({ alg: "EdDSA", typ: "21id-launch+jwt", kid: pair.kid, ...header })}.${enc({ iss: "https://app.21id.uz", aud: "app", iat: now, exp: now + 60 })}`;
    return `${input}.${sign(null, Buffer.from(input), pair.privateKey).toString("base64url")}`;
  };
  const real = { fetch: globalThis.fetch, now: Date.now };
  let published = [pairs[0]];
  let fetched = 0;
  let clock = now * 1000;
  Date.now = () => clock;
  globalThis.fetch = async () => (fetched++, Response.json({ keys: published.map((p) => ({ ...p.publicKey.export({ format: "jwk" }), kid: p.kid })) }));
  const check = (token) => verifyLaunch(token, { appId: "app", now }).then(() => "ok", (error) => error.message);
  try {
    assert.equal(await check(data(pairs[0])), "ok");
    assert.equal(await check(data(pairs[0])), "ok");
    assert.equal(fetched, 1);
    published = pairs;
    clock += 31_000;
    assert.equal(await check(data(pairs[1])), "ok");
    assert.equal(fetched, 2);
    assert.equal(await check(data(pairs[0], { alg: "none" })), "bad_header");
  } finally {
    globalThis.fetch = real.fetch;
    Date.now = real.now;
  }
});

test("an archive with a full-length name and a folder entry unpacks to its files", async () => {
  const name = "n".repeat(100);
  const back = await untarGz(await tarGz([{ path: name, data: bytes("x") }]));
  assert.deepEqual([...back.keys()], [name]);
  const tar = new Uint8Array(1536);
  tar.set(bytes("folder/"));
  tar[156] = "5".charCodeAt(0);
  const gz = new Uint8Array(await new Response(new Blob([tar]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  assert.equal((await untarGz(gz)).size, 0);
});

test("a preview build inlines styles and pictures, pins modules and reports what is missing", async () => {
  const base = {
    "21id.json": '{"slug":"demo","public":"public","server":"src/server.ts","schedules":[{"cron":"* * * * *","path":"/api/x"}]}',
    "public/index.html": '<!doctype html><head><link rel="stylesheet" href="/style.css"><link rel="icon" href="https://a.example/i.png"></head><body><img src="./icon.svg"><script type="module" src="./main.ts"></script></body>',
    "public/style.css": "body { background: url(./icon.svg) }",
    "public/icon.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
    "public/main.ts": 'import n from "https://esm.sh/n@1.0.0"; import data from "./data.json"; import "./extra.css"; console.log(n, data);',
    "public/data.json": "{}",
    "public/extra.css": "p { margin: 0 }",
    "public/.env": "SECRET=1",
    "src/server.ts": 'import "node:crypto"; export default { fetch: () => new Response() };',
    "node_modules/x/index.js": "",
    "key.pem": "",
  };
  const run = (entries, preview) =>
    buildProject({
      esbuild,
      appId: "a",
      preview,
      sdk: { client: "export const c = 1;", server: "export const s = 1;" },
      fetch: async (url) => new Response(url.endsWith("n@1.0.0") ? 'export * from "./m.js"; export { default } from "./m.js";' : "export default 1;"),
      files: files(entries),
    });
  const preview = await run(base, true);
  assert.match(preview.preview.css, /data:image\/svg/);
  assert.ok(preview.preview.server);
  const upload = await run(base, false);
  const paths = upload.files.map((file) => file.path);
  assert.ok(paths.includes("manifest.json") && paths.includes("server.js") && paths.includes("source/21id.lock.json"));
  assert.ok(!paths.some((path) => /\.env|\.pem|node_modules/.test(path)));
  // The lock written by one build holds for the next.
  await run(Object.fromEntries([...upload.source].map(([path, data]) => [path, new TextDecoder().decode(data)])), false);
  const code = (entries) => run(entries, false).then(() => "ok", (error) => error.code);
  for (const broken of [
    { "public/main.ts": 'import "./nope";' },
    { "public/main.ts": 'import "left-pad";' },
    { "public/main.ts": "const =" },
    { "src/server.ts": "export default (" },
  ]) assert.notEqual(await code({ ...base, ...broken }), "ok");
  for (const big of [{ "public/big.bin": "x".repeat(21 * 1024 * 1024) }, { "notes.txt": "x".repeat(6 * 1024 * 1024) }])
    assert.equal(await code({ ...base, ...big }), "too_large");
});

test("a fresh sign-in asks to log in again and names the owner from whatever the issuer gives", async () => {
  const { getSession, signIn, signOut } = await import("../app/lib/auth.ts");
  const real = globalThis.fetch;
  globalThis.location = { origin: "https://docs.example" };
  const names = [];
  try {
    for (const info of [{ sub: "1", preferred_username: "p" }, { sub: "1", login: "l" }, { sub: "1", name: "n" }, { sub: "1" }]) {
      let asked;
      globalThis.window = {
        open: () => ({
          location: {
            replace(href) {
              asked = new URL(href).searchParams;
              const channel = new BroadcastChannel("21id-docs-oauth");
              channel.postMessage(`?code=1&state=${asked.get("state")}`);
              channel.close();
            },
          },
        }),
      };
      // Revocation that fails must not break signing out.
      globalThis.fetch = async (url) => {
        if (String(url).endsWith("/revoke")) throw new Error("offline");
        return Response.json(String(url).endsWith("/userinfo") ? info : { access_token: "t" });
      };
      await signIn({ issuer: "https://issuer.example", clientId: "c" }, { fresh: true });
      assert.equal(asked.get("prompt"), "login");
      names.push(getSession().name);
      signOut();
    }
    assert.deepEqual(names, ["p", "l", "n", "1"]);
  } finally {
    globalThis.fetch = real;
  }
});
