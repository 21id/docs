// The smallest app, for an app that has never been deployed (the CLI's `21id init` offers more).
export const TEMPLATE: Record<string, (slug: string) => string> = {
  "21id.json": (slug) => `${JSON.stringify({ slug, public: "public", server: "src/server.ts" }, null, 2)}\n`,
  "public/index.html": () => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My 21ID app</title>
    <link rel="stylesheet" href="./style.css">
  </head>
  <body>
    <main>
      <h1 id="hello">Signing in…</h1>
      <button id="visit" disabled>Count my visit</button>
      <p id="count"></p>
    </main>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
`,
  "public/style.css": () => `:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
main { max-width: 28rem; margin: 4rem auto; padding: 0 1rem; text-align: center; }
button { font: inherit; padding: 0.6rem 1.2rem; border-radius: 8px; }
`,
  "public/main.ts": () => `import { connect } from "@21id/app/client";

const hello = document.querySelector("#hello")!;
const button = document.querySelector<HTMLButtonElement>("#visit")!;

const app = await connect();
if (app) {
  hello.textContent = \`Hello, \${app.user.nickname}!\`;
  button.disabled = false;
  button.onclick = async () => {
    const { visits } = await (await app.fetch("/api/visits", { method: "POST" })).json();
    document.querySelector("#count")!.textContent = \`Visits: \${visits}\`;
  };
}
`,
  "src/server.ts": () => `import { db, handleSession, session } from "@21id/app/server";

export default {
  async fetch(request: Request): Promise<Response> {
    const signIn = await handleSession(request);
    if (signIn) return signIn;
    const me = await session(request);
    if (!me) return new Response("Sign in first", { status: 401 });

    await db.migrate([{ id: "001_visits", sql: "CREATE TABLE visits (sub TEXT PRIMARY KEY, visits INTEGER NOT NULL)" }]);
    const { rows } = await db.query(
      "INSERT INTO visits (sub, visits) VALUES (?, 1) ON CONFLICT (sub) DO UPDATE SET visits = visits + 1 RETURNING visits",
      [me.user.sub],
    );
    return Response.json(rows[0]);
  },
};
`,
};
