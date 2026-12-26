import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/root-redirect.tsx"),
  route(":lang", "routes/home.tsx"),
  route(":lang/playground", "routes/playground.tsx"),
  route(":lang/console", "routes/console.tsx"),
  route(":lang/studio", "routes/studio.tsx"),
  route(":lang/*", "routes/docs.tsx"),
  route("api/search", "routes/search.ts"),
  route("md/*", "routes/md.ts"),
  route("llms.txt", "routes/llms.txt.ts"),
  route("llms-full.txt", "routes/llms-full.txt.ts"),
  route("docs-index.json", "routes/docs-index.ts"),
] satisfies RouteConfig;
