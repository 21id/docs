import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { claimsFor } from "../app/lib/playground/launch.ts";
import { readMessage } from "../app/lib/playground/protocol.ts";
import { decodeCode, encodeCode } from "../app/lib/playground/share.ts";

const frame = {};
const from = (data, source = frame, origin = "null") => readMessage({ source, origin, data }, frame, "run-1");

test("messages are accepted only from the sandboxed frame", () => {
  assert.deepEqual(from({ type: "21id:close" }), { type: "close" });
  assert.equal(from({ type: "21id:close" }, {}), null);
  assert.equal(from({ type: "21id:close" }, frame, "https://docs.21id.uz"), null);
  assert.equal(readMessage({ source: null, origin: "null", data: { type: "21id:close" } }, null, "run-1"), null);
});

test("only known, well-formed messages pass", () => {
  for (const url of ["http://example.org", "javascript:alert(1)", "/x", 5])
    assert.equal(from({ type: "21id:open-link", url }), null);
  for (const data of [null, "close", { type: "21id:launch" }, { type: "playground:console", run: "old", level: "log", text: "" }])
    assert.equal(from(data), null);
  assert.deepEqual(from({ type: "playground:signin", id: "1", scope: "email admin:all" }).scopes, ["openid", "profile", "email"]);
  assert.equal(claimsFor(["openid"]).email, undefined);
});

test("shared code round-trips and refuses garbage and oversized data", async () => {
  const code = { html: "<p>ы</p>", css: "p{}", js: "console.log(1)" };
  assert.deepEqual(await decodeCode(await encodeCode(code)), code);
  assert.equal(await decodeCode("not-code"), null);
  await assert.rejects(encodeCode({ ...code, js: "a".repeat(300_000) }).then(decodeCode).then((value) => value ?? Promise.reject(new Error("refused"))));
});

test("the sandbox has no same-origin access and no network", () => {
  const ui = readFileSync("app/components/playground.tsx", "utf8");
  assert.equal(ui.match(/sandbox="([^"]*)"/)[1], "allow-scripts allow-forms");
  const csp = readFileSync("sandbox-headers.conf", "utf8");
  assert.match(csp, /"sandbox allow-scripts allow-forms;/);
  assert.match(csp, /connect-src 'none'/);
  assert.doesNotMatch(csp, /allow-same-origin/);
  const module = { exports: {} };
  new Function("module", readFileSync("public/sandbox.js", "utf8"))(module);
  const { compose } = module.exports;
  const page = compose({ html: "", css: "</style><p>", js: 'const a = "</script>"', theme: "dark" }, "https://docs.21id.uz");
  assert.ok(!page.includes('"</script>"') && !page.includes("</style><p>"));
});

test("the preview provides RpcError, which apps import to handle platform errors", () => {
  const module = { exports: {} };
  new Function("module", readFileSync("public/sandbox.js", "utf8"))(module);
  const html = module.exports.compose({ html: "", css: "", js: "", server: "" }, "http://docs.invalid");
  const { imports } = JSON.parse(html.match(/<script type="importmap">(.*?)<\/script>/)[1]);
  assert.match(decodeURIComponent(imports["@21id/app/server"]), /export const RpcError=/);
});
