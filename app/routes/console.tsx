import { HomeLayout } from "fumadocs-ui/layouts/home";
import { useEffect, useRef } from "react";
import { startConsole } from "@/console/console.js";
import { SiteFooter } from "@/components/site-footer";
import { asLang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout";
import type { Route } from "./+types/console";

const text = {
  en: { title: "Sandbox console", lead: "Register an app, preview consent, sign in as a test student and call the test endpoints. Tokens stay in this tab's memory: reloading signs you out.", nojs: "The console needs JavaScript." },
  ru: { title: "Тестовый вход", lead: "Зарегистрируйте приложение, посмотрите экран согласия, войдите тестовым студентом и вызовите тестовые адреса. Токены хранятся только в памяти вкладки: после обновления нужно войти снова.", nojs: "Для консоли нужен JavaScript." },
};

export default function Page({ params }: Route.ComponentProps) {
  const lang = asLang(params.lang);
  const host = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const node = host.current!;
    startConsole(node, status.current!, lang);
    return () => node.replaceChildren();
  }, [lang]);

  return (
    <HomeLayout {...baseOptions(lang)}>
      <main className="wide">
        <title>{`${text[lang].title} · 21ID docs`}</title>
        <h1>{text[lang].title}</h1>
        <p className="lead">{text[lang].lead}</p>
        <p ref={status} className="console-status" role="status" />
        <div ref={host} className="console" />
        <noscript><p>{text[lang].nojs}</p></noscript>
        <SiteFooter lang={lang} />
      </main>
    </HomeLayout>
  );
}
