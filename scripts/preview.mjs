// Serves build/client like nginx does, with the same headers and redirects. For local checks only.
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const headers = (file) => Object.fromEntries([...readFileSync(file, "utf8").matchAll(/add_header (\S+) "([^"]*)"/g)].map((m) => [m[1], m[2]]));
const redirects = Object.fromEntries([...readFileSync("redirects.conf", "utf8").matchAll(/location = (\S+) \{ return 301 (\S+?); \}/g)].map((m) => [m[1], m[2]]));
const types = { ".html": "text/html", ".css": "text/css", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".wasm": "application/wasm", ".md": "text/markdown", ".txt": "text/plain", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (redirects[path]) return response.writeHead(301, { location: redirects[path] }).end();
  if (path === "/") return response.writeHead(302, { location: "/en" }).end();
  let file = join("build/client", path);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  const found = existsSync(file);
  if (!found) file = "build/client/__spa-fallback.html";
  const type = path === "/api/search" ? "application/json" : types[extname(file)] ?? "text/x-script";
  response.writeHead(found ? 200 : 404, { "content-type": `${type}; charset=utf-8`, ...headers(path === "/sandbox.html" ? "sandbox-headers.conf" : path.startsWith("/assets/build.worker-") ? "builder-headers.conf" : "security-headers.conf") });
  createReadStream(file).pipe(response);
}).listen(Number(process.env.PORT ?? 8114), "127.0.0.1");
