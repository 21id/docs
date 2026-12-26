// Server only: reads the OpenAPI files from disk. Client code imports from ./collections.
import { loader } from "fumadocs-core/source";
import { createOpenAPI, openapiSource } from "fumadocs-openapi/server";
import { docs } from "./collections";
import { i18n } from "./i18n";

export const openapi = createOpenAPI({ input: { web: "./openapi/web.json", auth: "./openapi/auth.json" } });

export const source = loader(
  { docs: docs.toFumadocsSource(), openapi: await openapiSource(openapi, { baseDir: "api", per: "tag" }) },
  { baseUrl: "/", i18n, plugins: [openapi.loaderPlugin()] },
);

export type DocPage = ReturnType<typeof source.getPages>[number];
