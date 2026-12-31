import type { Code } from "./share.ts";

const base = `:root { font-family: system-ui, sans-serif; color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
body { margin: 0; padding: 20px; }
button { font: inherit; font-weight: 600; padding: 10px 18px; border: 0; border-radius: 8px;
  background: #0a6fbd; color: #ffffff; cursor: pointer; }
button.ghost { background: transparent; color: inherit; box-shadow: inset 0 0 0 1px #8a918e; }
.row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.card { border: 1px solid #8a918e55; border-radius: 12px; padding: 16px; margin-top: 16px; }
`;

export const PRESETS = {
  signin: {
    html: `<h1>My app</h1>
<button id="signin">Sign in with 21ID</button>
<p id="out">Not signed in yet.</p>`,
    css: base,
    js: `import { signIn } from "@21id/app/client";

document.querySelector("#signin").addEventListener("click", async () => {
  try {
    const { claims } = await signIn({ scope: "openid profile" });
    document.querySelector("#out").textContent = "Hello, " + claims.nickname + "!";
    console.log("claims", claims);
  } catch (error) {
    document.querySelector("#out").textContent = "Sign-in was declined.";
    console.warn(error.message);
  }
});`,
  },
  profile: {
    html: `<div class="card">
  <h2 id="name">Loading…</h2>
  <p id="details"></p>
</div>
<div class="row">
  <button id="link" class="ghost">Open school site</button>
  <button id="close">Close app</button>
</div>`,
    css: base,
    js: `import { launch, openLink, close } from "@21id/app/client";

const { data, theme, lang } = await launch();
// In a real app, send data to your server and verify it there.
// Decoding in the page is only for showing what is inside.
const claims = JSON.parse(atob(data.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));

document.querySelector("#name").textContent = claims.nickname;
document.querySelector("#details").textContent = claims.campus + " · wave " + claims.wave;
console.log("theme:", theme, "lang:", lang);
console.log(claims);

document.querySelector("#link").onclick = () => openLink("https://21-school.ru");
document.querySelector("#close").onclick = () => close();`,
  },
  notes: {
    html: `<h1>Wall of notes</h1>
<form id="form">
  <input id="text" placeholder="Write a note" maxlength="200" required>
  <button>Add</button>
</form>
<ul id="list"></ul>
<p id="visits"></p>`,
    css: base + `input { font: inherit; padding: 9px; border-radius: 8px; border: 1px solid #8a918e; }`,
    js: `// On 21ID hosting db and kv live in src/server.ts. Here they run in the page so you can try them.
import { db, kv } from "@21id/app/server";

await db.migrate([{ id: "001", sql: "CREATE TABLE notes (id INTEGER PRIMARY KEY, text TEXT NOT NULL)" }]);

async function show() {
  const { rows } = await db.query("SELECT text FROM notes ORDER BY id DESC LIMIT 20");
  document.querySelector("#list").replaceChildren(...rows.map((row) => {
    const item = document.createElement("li");
    item.textContent = row.text; // never innerHTML for text from people
    return item;
  }));
}

document.querySelector("#form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#text");
  await db.query("INSERT INTO notes (text) VALUES (?)", [input.value]);
  input.value = "";
  await show();
});

const visits = ((await kv.get("visits")) ?? 0) + 1;
await kv.set("visits", visits, { ttl: 3600 });
document.querySelector("#visits").textContent = "KV counter: " + visits;
await show();`,
  },
  consent: {
    html: `<h1>Ask only what you need</h1>
<div class="row">
  <button id="basic">Sign in</button>
  <button id="more" class="ghost">Sign in with campus and email</button>
</div>
<pre id="out"></pre>`,
    css: base,
    js: `import { signIn } from "@21id/app/client";

async function ask(scope) {
  const out = document.querySelector("#out");
  try {
    const { claims, scope: granted } = await signIn({ scope });
    // A student can switch any optional permission off: check what was granted.
    out.textContent = "Granted: " + granted + "\\n\\n" + JSON.stringify(claims, null, 2);
    if (!granted.includes("email")) console.warn("No email: hide the email feature, do not block the app.");
  } catch (error) {
    out.textContent = "The student said no.";
  }
}

document.querySelector("#basic").onclick = () => ask("openid profile");
document.querySelector("#more").onclick = () => ask("openid profile s21:campus email");`,
  },
} satisfies Record<string, Code>;

export type PresetName = keyof typeof PRESETS;
