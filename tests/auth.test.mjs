// The studio sign-in against an issuer like the local demo (no ID token): the token must
// stay in memory, never in any browser storage, and sign-out must forget and revoke it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSession, signIn, signOut } from "../app/lib/auth.ts";

const issuer = "http://127.0.0.1:4444";
const writes = [];
const trap = (name) => new Proxy({}, { get: () => () => writes.push(name), set: () => (writes.push(name), true) });
for (const name of ["localStorage", "sessionStorage", "indexedDB"]) Object.defineProperty(globalThis, name, { configurable: true, value: trap(name) });
globalThis.document = { set cookie(value) { writes.push("cookie"); } };

test("sign-in keeps the token in memory and sign-out revokes it", async () => {
  let asked;
  globalThis.location = { origin: "http://127.0.0.1:8104" };
  globalThis.window = {
    open: () => ({
      location: {
        replace(href) {
          asked = new URL(href).searchParams;
          const back = new BroadcastChannel("21id-docs-oauth");
          // A forged answer with another state is ignored.
          back.postMessage("?code=evil&state=wrong");
          back.postMessage(`?code=c1&state=${asked.get("state")}`);
          back.close();
        },
      },
    }),
  };
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push([String(url), init]);
    if (String(url).endsWith("/oauth2/token")) return Response.json({ access_token: "secret-token" });
    if (String(url).endsWith("/userinfo")) return Response.json({ sub: "1", nickname: "owner" });
    return new Response(null);
  };

  await signIn({ issuer, clientId: "21id-docs" });
  assert.equal(asked.get("scope"), "openid profile apps:manage");
  assert.equal(asked.get("code_challenge_method"), "S256");
  assert.equal(calls[0][1].body.get("code"), "c1");
  assert.deepEqual([getSession().name, getSession().accessToken], ["owner", "secret-token"]);

  signOut();
  assert.equal(getSession(), null);
  const [url, init] = calls.at(-1);
  assert.equal(url, `${issuer}/oauth2/revoke`);
  assert.equal(init.body.get("token"), "secret-token");
  assert.deepEqual(writes, []);
});
