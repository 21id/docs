import { useFumadocsLoader } from "fumadocs-core/source/client";
import { createShikiHighlighter } from "fumadocs-core/highlight/shiki";
import { createOpenAPIPage } from "fumadocs-openapi/ui";
import { Callout } from "fumadocs-ui/components/callout";
import { createHighlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { DocsLayout } from "fumadocs-ui/layouts/notebook";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/notebook/page";
import { use, type ComponentProps } from "react";
import { LangContext, mdxComponents } from "@/components/mdx";
import { SiteFooter } from "@/components/site-footer";
import { PageActions } from "@/components/page-actions";
import { asLang, type Lang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout";
import { publicMarkdownUrl } from "@/lib/markdown";
import { docsClient } from "@/lib/collections";
import { source } from "@/lib/source.server";
import type { Route } from "./+types/docs";

// The API playground is off: the docs may not call the APIs; the sandbox console does.
// The default highlighter compiles WebAssembly, which our CSP forbids; use Shiki's JavaScript engine.
const OpenAPIPage = createOpenAPIPage({
  playground: { enabled: false },
  highlighter: createShikiHighlighter(
    () => createHighlighter({ themes: [], langs: [], engine: createJavaScriptRegexEngine({ forgiving: true }) }),
    { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false },
  ),
});

export async function loader({ params }: Route.LoaderArgs) {
  const lang = asLang(params.lang);
  const slugs = params["*"].split("/").filter(Boolean);
  const page = source.getPage(slugs, lang);
  if (!page) throw new Response("Not found", { status: 404 });
  const api: ComponentProps<typeof OpenAPIPage> | null = page.type === "openapi"
    ? page.data.getOpenAPIPageProps()
    : null;
  return {
    lang,
    path: page.type === "openapi" ? null : page.path,
    api,
    title: page.data.title,
    description: page.data.description ?? "",
    markdownUrl: publicMarkdownUrl(page.url),
    pageTree: await source.serializePageTree(source.getPageTree(lang)),
  };
}

function Body({ path }: { path: string }) {
  const page = docsClient.getPage(path);
  if (!page) throw new Error(`unknown page: ${path}`);
  const { toc } = use(page.load());
  return { toc, Mdx: page.body };
}

function Article({ lang, path, api, title, description, markdownUrl }: {
  lang: Lang; path: string | null; api: ComponentProps<typeof OpenAPIPage> | null; title: string; description: string; markdownUrl: string;
}) {
  const content = path === null ? null : Body({ path });
  return (
    <DocsPage toc={content?.toc} full={api !== null}>
      <title>{`${title} · 21ID docs`}</title>
      <meta name="description" content={description} />
      <DocsTitle>{title}</DocsTitle>
      <DocsDescription>{description}</DocsDescription>
      <PageActions lang={lang} markdownUrl={markdownUrl} />
      <DocsBody>
        {api !== null && lang === "ru" && (
          <Callout>Эта страница собрана из OpenAPI-файла, поэтому описания операций и полей — на английском.</Callout>
        )}
        {content ? <content.Mdx components={mdxComponents} /> : <OpenAPIPage {...api!} />}
      </DocsBody>
      <SiteFooter lang={lang} />
    </DocsPage>
  );
}

export default function Page({ loaderData }: Route.ComponentProps) {
  const { pageTree, ...page } = useFumadocsLoader(loaderData);
  return (
    <LangContext value={page.lang}>
      <DocsLayout {...baseOptions(page.lang)} tree={pageTree} tabMode="navbar" nav={{ ...baseOptions(page.lang).nav, mode: "top" }}>
        <Article key={`${page.lang}/${page.title}`} {...page} />
      </DocsLayout>
    </LangContext>
  );
}
