// Every internal link and #anchor of the built site, Markdown files and redirects must resolve.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const out = "build/client";
const files = readdirSync(out, { recursive: true, encoding: "utf8" });
const find = (path) => [join(out, path), join(out, path, "index.html")].find((p) => existsSync(p) && statSync(p).isFile());
const ids = new Map();
const idsOf = (file) => {
  if (!ids.has(file)) ids.set(file, new Set([...readFileSync(file, "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  return ids.get(file);
};
const broken = [];
const check = (from, href) => {
  const [path, anchor] = href.replace(/\?[^#]*/, "").split("#");
  const target = find(decodeURI(path));
  if (!target) broken.push(`${from}: ${href}`);
  else if (anchor && target.endsWith(".html") && !idsOf(target).has(decodeURIComponent(anchor))) broken.push(`${from}: ${href} (anchor)`);
};

for (const name of files) {
  const file = join(out, name);
  if (name.endsWith(".html")) {
    for (const [, href] of readFileSync(file, "utf8").matchAll(/<(?:a|link|script|img)\b[^>]*?\s(?:href|src)="(\/[^"/][^"]*|\/)"/g))
      if (href !== "/") check(name, href);
  } else if (name.endsWith(".md")) {
    for (const [, href] of readFileSync(file, "utf8").matchAll(/\]\((\/[^)\s]+)\)/g)) check(name, href);
  }
}
for (const [, target] of readFileSync("redirects.conf", "utf8").matchAll(/return 301 (\S+?);/g)) check("redirects.conf", target);

for (const line of broken) console.log(line);
console.log(broken.length ? `link check: ${broken.length} broken` : `link check: ok (${files.filter((f) => f.endsWith(".html")).length} pages)`);
process.exitCode = broken.length ? 1 : 0;
