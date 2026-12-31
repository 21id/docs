// The Markdown form of every page, for "Copy page", llms.txt and AI agents.
import type { Lang } from "./i18n";
import { SITE } from "./i18n";
import { source, type DocPage } from "./source.server";

export const markdownUrl = (url: string) => `/md${url.split("/").length === 2 ? `${url}/index` : url}.md`;
/** The public address of a page's Markdown (the build moves /md/… next to the page). */
export const publicMarkdownUrl = (url: string) => markdownUrl(url).slice(3);

function operations(page: DocPage & { type: "openapi" }): string {
  const { bundled } = page.data.getSchema() as { bundled: any };
  const wanted = new Set((page.data.getOpenAPIPageProps().operations ?? []).map((o: any) => `${o.method} ${o.path}`));
  const schema = (value: any, depth = 0): string => {
    if (!value) return "any";
    if (value.$ref) return value.$ref.split("/").pop();
    if (value.anyOf) return value.anyOf.map((v: any) => schema(v, depth)).join(" | ");
    if (value.type === "array") return `${schema(value.items, depth)}[]`;
    if (value.properties && depth < 1)
      return `{ ${Object.entries(value.properties).map(([k, v]) => `${k}: ${schema(v, depth + 1)}`).join(", ")} }`;
    return value.type ?? "any";
  };
  const body = (content: any) => content?.["application/json"]?.schema;
  const resolve = (value: any) => (value?.$ref ? bundled.components.schemas[value.$ref.split("/").pop()] : value);
  const out: string[] = [`Base URL: ${bundled.servers[0].url}`];
  for (const [path, item] of Object.entries<any>(bundled.paths))
    for (const [method, op] of Object.entries<any>(item)) {
      if (!wanted.has(`${method} ${path}`)) continue;
      out.push(`\n## ${method.toUpperCase()} ${path}\n\n${op.summary ?? ""}${op.description ? `\n\n${op.description}` : ""}`);
      for (const p of op.parameters ?? []) out.push(`- ${p.name} (${p.in}${p.required ? ", required" : ""}): ${schema(p.schema)}`);
      const request = body(op.requestBody?.content);
      if (request) out.push(`- body: ${schema(resolve(request))}`);
      for (const [status, response] of Object.entries<any>(op.responses ?? {}))
        out.push(`- ${status}: ${schema(resolve(body(response.content)))}`);
    }
  return out.join("\n");
}

export async function pageMarkdown(page: DocPage): Promise<string> {
  const text = page.type === "openapi" ? operations(page) : await page.data.getText("processed");
  return `# ${page.data.title}\n\nSource: ${SITE}${page.url}\n\n${page.data.description ? `${page.data.description}\n\n` : ""}${text.trim()}\n`;
}

export const pages = (lang: Lang) => source.getPages(lang);
