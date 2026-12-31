import { SITE } from "@/lib/i18n";
import { pages, publicMarkdownUrl } from "@/lib/markdown";

export function loader() {
  const list = (lang: "en" | "ru") =>
    pages(lang).map((p) => `- [${p.data.title}](${SITE}${publicMarkdownUrl(p.url)})${p.data.description ? `: ${p.data.description}` : ""}`);
  return new Response(
    [
      "# 21ID developer documentation",
      "",
      "> 21ID provides OpenID Connect sign-in and mini-app hosting for verified School 21 students.",
      "",
      `- All pages in one file: ${SITE}/llms-full.txt`,
      `- Rules for coding agents building a mini-app: ${SITE}/mini-app-rules.md`,
      `- OpenAPI: ${SITE}/openapi/web.json, ${SITE}/openapi/auth.json`,
      "",
      "## Starter app",
      "",
      "`21id init my-app --template starter` creates a phone-first mini-app with sign-in, screens, a server, SQLite and KV: TypeScript, one stylesheet and `@21id/app`, no framework and no npm packages.",
      `Its rules for coding agents (\`AGENTS.md\`) are at the end of ${SITE}/llms-full.txt.`,
      "",
      "## Pages",
      ...list("en"),
      "",
      "## Страницы на русском",
      ...list("ru"),
      "",
    ].join("\n"),
  );
}
