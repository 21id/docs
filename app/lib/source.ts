import { loader } from "fumadocs-core/source";
import { defineDocs } from "fumadocs-mdx/macro";
import { createOpenAPI, openapiSource } from "fumadocs-openapi/server";
import { i18n } from "./i18n";

const docs = defineDocs({ dir: "content/docs", docs: { postprocess: { includeProcessedMarkdown: true } } });
export const docsClient = docs.client();

export const openapi = createOpenAPI({ input: { web: "./openapi/web.json", auth: "./openapi/auth.json" } });

export const source = loader(
  { docs: docs.toFumadocsSource(), openapi: await openapiSource(openapi, { baseDir: "api", per: "tag" }) },
  { baseUrl: "/", i18n, plugins: [openapi.loaderPlugin()] },
);

export type DocPage = ReturnType<typeof source.getPages>[number];
