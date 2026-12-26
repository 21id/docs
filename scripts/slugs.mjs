// Page slugs of the API reference: one page per tag of the vendored OpenAPI files.
import { readFileSync } from "node:fs";

export function apiSlugs() {
  const tags = new Set();
  for (const name of ["web", "auth"]) {
    const spec = JSON.parse(readFileSync(`openapi/${name}.json`, "utf8"));
    for (const item of Object.values(spec.paths))
      for (const operation of Object.values(item)) operation.tags.forEach((tag) => tags.add(tag));
  }
  return [...tags].map((tag) => `api/${tag}`);
}
