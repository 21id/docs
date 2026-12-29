// The sandbox console (register an app, consent preview, test sign-in, keys) on a stand-in
// page and a stand-in 21ID, through the real sign-in code.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { startConsole } from "../app/console/console.js";

// Just enough of the DOM: the console builds everything itself and never parses HTML.
class Element extends EventTarget {
  children = [];
  disabled = false;
  checked = false;
  constructor(tag) {
    super();
    this.tag = tag;
  }
  append(...nodes) {
    this.children.push(...nodes.map((node) => (node instanceof Element ? node : String(node))));
  }
  prepend(node) {
    this.children.unshift(node);
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  get all() {
    return this.children.flatMap((child) => (child instanceof Element ? [child, ...child.all] : []));
  }
  get textContent() {
    return this.children.map((child) => (child instanceof Element ? child.textContent : child)).join("");
  }
  set textContent(text) {
    this.children = [String(text)];
  }
  // A select without a choice shows its first option.
  get value() {
    return this.chosen ?? (this.tag === "select" ? (this.all.find((node) => node.tag === "option")?.value ?? "") : "");
  }
  set value(value) {
    this.chosen = value;
  }
  querySelectorAll(selector) {
    return this.all.filter((node) => node.tag === "input" && (selector !== "input:checked" || node.checked));
  }
  scrollIntoView() {}
}
globalThis.document = { createElement: (tag) => new Element(tag) };
globalThis.FormData = class extends Map {
  constructor(form) {
    super(form.all.filter((node) => node.name && (node.type !== "checkbox" || node.checked)).map((node) => [node.name, node.value || (node.type === "checkbox" ? "on" : "")]));
  }
};

const APP = {
  id: "a1", name: "Rooms", status: "draft", test_client_id: "test-1", client_id: "prod-1", client_type: "public",
  redirect_uri: "https://rooms.example/cb", testers: [{ nickname: "anna", status: "invited" }],
  scopes: ["openid", "profile", "directory:read", "messages:send"],
};
const CONFIG = { issuer: "https://id.example", appUrl: "https://app.example", docsUrl: "https://docs.example", clientId: "docs" };
const real = globalThis.fetch;
afterEach(() => (globalThis.fetch = real));

let sent; // requests the console made
let replies; // method + path -> () => Response
let signIns; // parameters of each sign-in tab
let subject;
let confirmed;

const settle = async () => {
  for (let i = 0; i < 10; i++) await new Promise((resolve) => setTimeout(resolve, 2));
};

async function open({ app = APP, apps = [app], configStatus = 200, lang = "en" } = {}) {
  sent = [];
  signIns = [];
  subject = "s1";
  confirmed = true;
  replies = {
    "GET /apps": () => Response.json(apps),
    [`GET /apps/${app.id}/actions`]: () => Response.json({ slug: null, items: [] }),
    [`GET /apps/${app.id}/keys`]: () => Response.json({ items: [] }),
    [`GET /apps/${app.id}/notification-templates`]: () => Response.json([]),
    [`GET /apps/${app.id}/message-limits`]: () => Response.json({ daily: 10 }),
  };
  globalThis.window = {
    confirm: () => confirmed,
    open: () => ({
      location: {
        replace(href) {
          const query = new URL(href).searchParams;
          signIns.push(Object.fromEntries(query));
          const channel = new BroadcastChannel("21id-docs-oauth");
          channel.postMessage(`?code=c&state=${query.get("state")}`);
          channel.close();
        },
      },
    }),
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input), CONFIG.docsUrl);
    if (url.pathname === "/config.json") return Response.json(CONFIG, { status: configStatus });
    if (url.pathname === "/auth/scopes")
      return Response.json([{ id: "openid", locked: true, titles: { en: "Identity" } }, { id: "profile", locked: true }, { id: "email", titles: { en: "E-mail" } }, { id: "apps:manage" }]);
    if (url.pathname === "/oauth2/token") return Response.json({ access_token: `token-${signIns.length}`, scope: "openid" });
    if (url.pathname === "/userinfo") return Response.json({ sub: subject, preferred_username: "owner" });
    const key = `${init.method ?? "GET"} ${url.pathname.replace("/api/v1", "")}`;
    sent.push({ key, auth: init.headers?.Authorization, body: init.body && JSON.parse(init.body) });
    assert.ok(replies[key], `unexpected request ${key}`);
    return replies[key]();
  };
  const host = new Element("div");
  const status = new Element("p");
  startConsole(host, status, lang);
  await settle();
  const find = (predicate) => host.all.filter(predicate);
  const click = async (label, root = host) => {
    const button = root.all.find((node) => node.tag === "button" && node.textContent === label);
    assert.ok(button, `no button "${label}"`);
    button.dispatchEvent(new Event(button.type === "submit" ? "noop" : "click"));
    await settle();
  };
  const named = (name) => find((node) => node.name === name)[0];
  const submit = async (label) => {
    const form = find((node) => node.tag === "form" && node.all.some((each) => each.type === "submit" && each.textContent === label))[0];
    assert.ok(form, `no form "${label}"`);
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    await settle();
  };
  const choose = async (select, value) => {
    select.value = value;
    select.dispatchEvent(new Event("change"));
    await settle();
  };
  const signIn = () => click("Sign in with 21ID");
  const openApp = async () => {
    await signIn();
    await choose(find((node) => node.tag === "select")[0], app.id);
  };
  return { host, status, find, click, named, submit, choose, signIn, openApp };
}

test("a missing configuration says so and offers no sign-in", async () => {
  const page = await open({ configStatus: 500 });
  assert.match(page.status.textContent, /Could not load/);
  assert.equal(page.host.all.length, 0);
});

test("registration sends the chosen permissions with their reasons, never apps:manage", async () => {
  const page = await open({ apps: [] });
  await page.signIn();
  assert.match(page.host.textContent, /No apps yet/);
  assert.equal(signIns[0].scope, "openid profile apps:manage");
  const boxes = page.find((node) => node.name === "scope");
  assert.deepEqual(boxes.map((box) => box.value), ["openid", "profile", "email"]);
  boxes[2].checked = true;
  const extra = page.named("actionScopes");
  extra.value = "app.rooms.book  email";
  extra.dispatchEvent(new Event("change"));
  page.named("reason:email").value = "to write to you";
  page.named("reason:app.rooms.book").value = "to book";
  for (const [name, value] of Object.entries({ name: "Rooms", redirect_uri: "https://rooms.example/cb", client_type: "public" })) page.named(name).value = value;
  replies["POST /apps"] = () => Response.json(APP);
  replies["GET /apps"] = () => Response.json([APP]);
  await page.submit("Create");
  const { body } = sent.find((each) => each.key === "POST /apps");
  assert.deepEqual(body.scopes, ["openid", "profile", "email", "app.rooms.book"]);
  assert.deepEqual(body.scope_reasons, { email: "to write to you", "app.rooms.book": "to book" });
  assert.deepEqual([body.domain, body.device_flow, body.hosting], ["rooms.example", false, false]);
  assert.equal(page.status.textContent, "Done.");
  assert.match(page.host.textContent, /Test client ID: test-1/);
});

test("an ended session returns to sign-in and forgets the token; other errors are shown", async () => {
  const page = await open();
  replies["GET /apps"] = () => Response.json({ message: "Too many requests" }, { status: 429 });
  await page.signIn();
  assert.equal(page.status.textContent, "Something went wrong: Too many requests");
  replies["GET /apps"] = () => new Response(null, { status: 401 });
  await page.signIn();
  assert.equal(page.status.textContent, "Your session ended. Sign in again.");
  assert.equal(page.status.className, "error");
  assert.ok(page.find((node) => node.textContent === "Sign in with 21ID").length);
});

test("a key change asks for a fresh sign-in and repeats it only for the same student", async () => {
  for (const [who, repeated] of [["s1", 2], ["someone-else", 1]]) {
    const page = await open();
    await page.openApp();
    replies["POST /apps/a1/keys"] = () => Response.json({ code: "recent_sign_in_required" }, { status: 403 });
    await page.click("New key");
    assert.match(page.status.textContent, /sign in again/);
    subject = who;
    replies["POST /apps/a1/keys"] = () => Response.json({ id: "k", prefix: "ab", mode: "test", key: "whole-secret" });
    await page.click("Sign in again", page.status);
    assert.equal(signIns.at(-1).prompt, "login");
    assert.equal(sent.filter((each) => each.key === "POST /apps/a1/keys").length, repeated, who);
  }
});

test("a new key is shown once and revoking needs a confirmation", async () => {
  const page = await open();
  replies["GET /apps/a1/keys"] = () => Response.json({ items: [{ id: "old", prefix: "zz", mode: "live", revoked_at: 1 }, { id: "k1", prefix: "ab", mode: "test" }] });
  await page.openApp();
  replies["POST /apps/a1/keys"] = () => Response.json({ id: "k2", prefix: "cd", mode: "test", key: "whole-secret" });
  await page.click("New key");
  assert.match(page.host.textContent, /shown only once\.whole-secret/);
  assert.equal(sent.at(-1).body.mode, "test");
  replies["DELETE /apps/a1/keys/k1"] = () => new Response(null, { status: 204 });
  const revoke = () => page.find((node) => node.tag === "li" && node.textContent.startsWith("ab…"))[0];
  confirmed = false;
  await page.click("Revoke", revoke());
  assert.ok(!sent.some((each) => each.key.startsWith("DELETE")));
  confirmed = true;
  await page.click("Revoke", revoke());
  assert.ok(sent.some((each) => each.key === "DELETE /apps/a1/keys/k1"));
});

test("test sign-in, consent preview and test calls use the app's own token, not the owner's", async () => {
  const page = await open();
  await page.openApp();
  replies["GET /apps/a1/consent-preview"] = () =>
    Response.json({
      app: { name: "Rooms", domain: "rooms.example", icon_url: "/i.png", privacy_url: "https://rooms.example/p" },
      scopes: [{ id: "openid", title: "Identity", description: "d", locked: true }, { id: "directory:read", title: "Students", description: "d", sensitive: true, reason: "r", provider: { name: "P" } }, { id: "other", title: "Hidden", description: "d" }],
    });
  await page.click("Preview consent");
  assert.match(page.host.textContent, /Rooms wants access to/);
  assert.match(page.host.textContent, /Students \(through P\)/);
  assert.doesNotMatch(page.host.textContent, /Hidden/);

  replies["POST /apps/a1/test-token"] = () => Response.json({ token: "app-test-token" });
  replies["GET /sandbox/students"] = () => Response.json([{ nickname: "testanna" }]);
  replies["GET /sandbox/directory"] = () => Response.json([]);
  await page.click("GET students");
  assert.match(page.host.textContent, /testanna/);
  await page.click("GET directory");
  assert.equal(sent.filter((each) => each.key === "POST /apps/a1/test-token").length, 1);
  assert.equal(sent.at(-1).auth, "Bearer app-test-token");
  assert.ok(!page.find((node) => node.textContent === "GET me/card").length);

  await page.click("Run test sign-in");
  assert.deepEqual([signIns.at(-1).client_id, signIns.at(-1).prompt], ["test-1", "consent"]);
  await page.click("GET students");
  assert.equal(sent.at(-1).auth, "Bearer token-2");
  // Other permissions make another token.
  const box = page.find((node) => node.type === "checkbox" && node.value === "directory:read")[0];
  box.checked = false;
  const fieldset = page.find((node) => node.tag === "fieldset" && node.all.includes(box))[0];
  fieldset.dispatchEvent(new Event("change"));
  await page.click("GET students");
  assert.equal(sent.at(-1).auth, "Bearer app-test-token");
});

test("an approved confidential app: secret, tester, action, template, message and server code", async () => {
  const app = { ...APP, status: "approved", client_type: "confidential" };
  const page = await open({ app });
  replies["GET /apps/a1/actions"] = () => Response.json({ slug: "rooms", items: [{ id: "app.rooms.book", status: "draft" }, { id: "app.rooms.x", status: "rejected", review_reason: "why" }] });
  replies["GET /apps/a1/notification-templates"] = () => Response.json([{ id: "t1", status: "approved", text: "Hi {{name}}" }]);
  await page.openApp();
  assert.match(page.host.textContent, /why/);
  assert.ok(!page.find((node) => node.textContent === "Run test sign-in").length);

  // The secret stays on a server: the sample reads it from there and never carries a value.
  const language = page.find((node) => node.tag === "select" && node.all.some((each) => each.value === "python"))[0];
  assert.match(page.host.textContent, /CLIENT_SECRET/);
  await page.choose(language, "python");
  assert.match(page.host.textContent, /client_secret=os\.environ\["ID21_CLIENT_SECRET"\]/);

  replies["POST /apps/a1/secret"] = () => Response.json({ client_secret: "one-time" });
  await page.click("New test secret");
  assert.match(page.host.textContent, /one-time/);

  replies["PATCH /apps/a1/actions/app.rooms.book"] = () => new Response(null, { status: 204 });
  await page.click("Send for review");
  assert.deepEqual(sent.find((each) => each.key.startsWith("PATCH")).body, { submit: true });
  await page.choose(page.find((node) => node.tag === "select")[0], "a1");

  replies["POST /apps/a1/testers"] = () => Response.json({});
  page.named("nickname").value = "  bob ";
  await page.submit("Invite");
  assert.deepEqual(sent.find((each) => each.key === "POST /apps/a1/testers").body, { nickname: "bob" });

  replies["POST /apps/a1/actions"] = () => Response.json({});
  // The registration form has a "Create" of its own: this is the one of the action.
  const action = page.find((node) => node.tag === "form" && node.all.some((each) => each.name === "slug"))[0];
  assert.equal(page.named("slug").readOnly, true);
  action.all.find((node) => node.name === "name" && node.pattern).value = "cancel";
  action.dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
  assert.equal(sent.find((each) => each.key === "POST /apps/a1/actions").body.sensitive, false);

  replies["POST /apps/a1/notification-templates"] = () => Response.json({});
  page.named("text").value = "Room {{room}} at {{time}}";
  await page.submit("Send for review");
  assert.deepEqual(Object.keys(sent.find((each) => each.key === "POST /apps/a1/notification-templates").body.fields), ["room", "time"]);

  page.named("template").value = "t1";
  page.named("values").value = "{bad";
  await page.submit("Check message");
  assert.equal(page.status.textContent, "Values must be valid JSON.");
  page.named("values").value = '{"name":"A"}';
  replies["POST /apps/a1/test-token"] = () => Response.json({ token: "tt" });
  replies["POST /sandbox/messages"] = () => Response.json({ accepted: true });
  await page.submit("Check message");
  assert.equal(sent.at(-1).body.recipient, "testanna");
});

test("a public app gets a browser button sample and signing out forgets the session", async () => {
  const page = await open({ lang: "en" });
  await page.openApp();
  assert.match(page.host.textContent, /auth\/static\/button\.js/);
  const language = page.find((node) => node.tag === "select" && node.all.some((each) => each.value === "curl"))[0];
  await page.choose(language, "curl");
  assert.match(page.host.textContent, /code_challenge_method=S256/);
  assert.doesNotMatch(page.host.textContent, /-u "test-1/);
  await page.click("Sign out");
  assert.equal(page.host.all.filter((node) => node.tag === "button").length, 1);
});
