import { HomeLayout } from "fumadocs-ui/layouts/home";
import { SiteFooter } from "@/components/site-footer";
import { Studio } from "@/components/studio/studio";
import { asLang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout";
import { studioStrings } from "@/lib/studio/strings";
import type { Route } from "./+types/studio";

export default function Page({ params }: Route.ComponentProps) {
  const lang = asLang(params.lang);
  const t = studioStrings[lang];
  return (
    <HomeLayout {...baseOptions(lang)}>
      <main className="wide studio">
        <title>{`${t.title} · 21ID docs`}</title>
        <h1>{t.title}</h1>
        <p className="lead">{t.lead}</p>
        <Studio lang={lang} />
        <SiteFooter lang={lang} />
      </main>
    </HomeLayout>
  );
}
