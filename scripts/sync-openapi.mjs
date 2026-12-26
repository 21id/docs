// Copies what the docs take from the other repositories: the public part of the service OpenAPI
// files, the SDK the studio builds with and the starter's rules for coding agents. Run after a change there:
//   node scripts/sync-openapi.mjs [dir-with-auth-api-web-app-and-serverless]
import { readFileSync, writeFileSync } from "node:fs";

const root = process.argv[2] ?? "..";
const TAGS = { "/api/v1/sandbox/": "sandbox", "/api/v1/apps": "apps", "/api/v1/": "student-data", "/api/public/": "public", "/": "sign-in" };
writeFileSync("content/agents/starter-rules.md", readFileSync(`${root}/serverless/examples/starter/AGENTS.md`));
for (const name of ["client", "server"])
  writeFileSync(`app/lib/studio/sdk/${name}.ts`, readFileSync(`${root}/serverless/packages/sdk/src/${name}.ts`));
const sources = [
  ["web", `${root}/web-app/openapi.json`, "https://app.21id.uz", (path) => path.startsWith("/api/v1/") || path.startsWith("/api/public/")],
  ["auth", `${root}/auth-api/openapi.json`, "https://auth.21id.uz", (path) => path === "/auth/scopes"],
];

for (const [name, file, server, keep] of sources) {
  const spec = JSON.parse(readFileSync(file, "utf8"));
  const paths = {};
  for (const [path, item] of Object.entries(spec.paths).filter(([path]) => keep(path))) {
    const tag = Object.entries(TAGS).find(([prefix]) => path.startsWith(prefix))[1];
    paths[path] = Object.fromEntries(Object.entries(item).map(([method, op]) => [method, { ...op, tags: [name === "auth" ? "permissions" : tag] }]));
  }
  // Only the schemas these paths reach.
  const schemas = {};
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    const ref = typeof node.$ref === "string" && node.$ref.split("/").pop();
    if (ref && !schemas[ref]) visit((schemas[ref] = spec.components.schemas[ref]));
    Object.values(node).forEach(visit);
  };
  visit(paths);
  const out = {
    openapi: spec.openapi,
    info: { title: name === "web" ? "21ID API" : "21ID sign-in service", version: spec.info.version },
    servers: [{ url: server }],
    paths,
    components: { ...spec.components, schemas },
  };
  writeFileSync(`openapi/${name}.json`, `${JSON.stringify(out, null, 1)}\n`);
  console.log(name, Object.keys(paths).length, "paths");
}
