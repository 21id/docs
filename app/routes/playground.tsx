import { HomeLayout } from "fumadocs-ui/layouts/home";
import { Playground } from "@/components/playground";
import { SiteFooter } from "@/components/site-footer";
import { asLang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout";
import type { Route } from "./+types/playground";

const text = {
  en: { title: "Playground", lead: "Edit the page on the left and use it on the right. The 21ID window, sign-in, database and KV are imitations." },
  ru: { title: "Песочница кода", lead: "Слева редактируйте страницу, справа пользуйтесь ею. Окно 21ID, вход, база и KV здесь имитируются." },
};

export default function Page({ params }: Route.ComponentProps) {
  const lang = asLang(params.lang);
  return (
    <HomeLayout {...baseOptions(lang)}>
      <main className="wide">
        <title>{`${text[lang].title} · 21ID docs`}</title>
        <h1>{text[lang].title}</h1>
        <p className="lead">{text[lang].lead}</p>
        <Playground key={lang} lang={lang} />
        <SiteFooter lang={lang} />
      </main>
    </HomeLayout>
  );
}
