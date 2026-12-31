import { asLang } from "@/lib/i18n";
import { pageMarkdown } from "@/lib/markdown";
import { source } from "@/lib/source.server";
import type { Route } from "./+types/md";

export async function loader({ params }: Route.LoaderArgs) {
  const [lang, ...slugs] = params["*"].replace(/\.md$/, "").split("/");
  if (slugs.at(-1) === "index") slugs.pop();
  const page = source.getPage(slugs, asLang(lang));
  if (!page) throw new Response("Not found", { status: 404 });
  return new Response(await pageMarkdown(page));
}
