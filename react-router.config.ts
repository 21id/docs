import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";
import { apiSlugs } from "./scripts/slugs.mjs";

const languages = ["en", "ru"];
// `section/page.mdx` -> `section/page`; `.ru.mdx` files are translations of the same slug.
const slugs = readdirSync("content/docs", { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".mdx") && !file.endsWith(".ru.mdx"))
  .map((file) => file.replace(/(^|\/)index\.mdx$/, "").replace(/\.mdx$/, ""));

export default {
  ssr: false,
  prerender() {
    const pages = [...slugs, ...apiSlugs()];
    return [
      "/", "/llms.txt", "/llms-full.txt", "/api/search", "/docs-index.json",
      ...languages.flatMap((lang) => [
        `/${lang}`, `/${lang}/playground`, `/${lang}/console`, `/${lang}/studio`,
        ...pages.flatMap((slug) => [`/${lang}/${slug}`, `/md/${lang}/${slug || "index"}.md`]),
      ]),
    ];
  },
} satisfies Config;
