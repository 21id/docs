// Turns the prerendered site into what nginx serves under a strict CSP.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = "build/client";
const files = (dir) => readdirSync(dir, { recursive: true, encoding: "utf8" });

// script-src is 'self' only: every inline script becomes a file named by its content.
mkdirSync(join(out, "_inline"), { recursive: true });
const written = new Set();
for (const file of files(out).filter((name) => name.endsWith(".html") && name !== "sandbox.html")) {
  const path = join(out, file);
  const html = readFileSync(path, "utf8").replace(/<script([^>]*)>([\s\S]*?)<\/script>/g, (tag, attributes, code) => {
    if (/\ssrc=|type="application\/(ld\+)?json"/.test(attributes) || !code) return tag;
    const name = `/_inline/${createHash("sha256").update(code).digest("hex").slice(0, 16)}.js`;
    if (!written.has(name)) {
      written.add(name);
      writeFileSync(join(out, name), code);
    }
    // React treats `<script async src>` as a resource and skips it while hydrating, but the app
    // renders this one inline: keeping `async` breaks hydration (#418). Modules defer anyway.
    return `<script${attributes.replace(/\sasync(="")?/, "")} src="${name}"></script>`;
  });
  writeFileSync(path, html);
}

// Markdown sits next to its page: /en/sign-in/oauth.md
cpSync(join(out, "md"), out, { recursive: true });
rmSync(join(out, "md"), { recursive: true });
cpSync("openapi", join(out, "openapi"), { recursive: true });
console.log(`postbuild: ${written.size} inline scripts externalised`);
