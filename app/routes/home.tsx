import { HomeLayout } from "fumadocs-ui/layouts/home";
import { AppWindow, BookOpen, Braces, GraduationCap, KeyRound, Rocket, ShieldCheck, SquareTerminal } from "lucide-react";
import { Link } from "react-router";
import { SiteFooter } from "@/components/site-footer";
import { Playground } from "@/components/playground";
import { asLang } from "@/lib/i18n";
import { baseOptions } from "@/lib/layout";
import type { Route } from "./+types/home";

const sections = [
  ["start", Rocket], ["sign-in", KeyRound], ["mini-apps", AppWindow], ["cli-sdk", SquareTerminal],
  ["api", Braces], ["guide", GraduationCap], ["security", ShieldCheck], ["changelog", BookOpen],
] as const;

const text = {
  en: {
    title: "Build with 21ID", lead: "Sign-in and mini-apps for verified School 21 students. Try it here, then ship it.",
    primary: "Add Sign in with 21ID", secondary: "Build a mini-app", sections: "Sections", try: "Try it now",
    cards: {
      start: ["Start", "What 21ID is, and AI tools"], "sign-in": ["Sign in with 21ID", "Button, OAuth, permissions"],
      "mini-apps": ["Mini-apps", "Your app inside 21ID"], "cli-sdk": ["CLI and SDK", "Commands and functions"],
      api: ["API reference", "Endpoints from OpenAPI"], guide: ["Student guide", "Signing in and your data"],
      security: ["Security and review", "Checklists and rules"], changelog: ["Changelog", "What changed"],
    },
  },
  ru: {
    title: "Разработка с 21ID", lead: "Вход и мини-приложения для подтверждённых студентов Школы 21. Попробуйте здесь и запускайте.",
    primary: "Добавить вход через 21ID", secondary: "Сделать мини-приложение", sections: "Разделы", try: "Попробуйте",
    cards: {
      start: ["Начало", "Что такое 21ID и инструменты ИИ"], "sign-in": ["Вход через 21ID", "Кнопка, OAuth, разрешения"],
      "mini-apps": ["Мини-приложения", "Ваше приложение внутри 21ID"], "cli-sdk": ["CLI и SDK", "Команды и функции"],
      api: ["Справочник API", "Методы из OpenAPI"], guide: ["Студенту", "Вход и ваши данные"],
      security: ["Безопасность и проверка", "Чек-листы и правила"], changelog: ["Изменения", "Что нового"],
    },
  },
};

export default function Home({ params }: Route.ComponentProps) {
  const lang = asLang(params.lang);
  const t = text[lang];
  return (
    <HomeLayout {...baseOptions(lang)}>
      <main className="wide home">
        <title>{`${t.title} · 21ID docs`}</title>
        <meta name="description" content={t.lead} />
        <header>
          <h1>{t.title}</h1>
          <p className="lead">{t.lead}</p>
          <div className="actions">
            <Link className="primary" to={`/${lang}/sign-in`}>{t.primary}</Link>
            <Link to={`/${lang}/mini-apps`}>{t.secondary}</Link>
          </div>
        </header>
        <h2>{t.sections}</h2>
        <ul className="cards">
          {sections.map(([id, Icon], index) => (
            <li key={id} style={{ animationDelay: `${index * 50}ms` }}>
              <Link to={`/${lang}/${id}`}>
                <Icon strokeWidth={1.75} />
                <span><strong>{t.cards[id][0]}</strong><small>{t.cards[id][1]}</small></span>
              </Link>
            </li>
          ))}
        </ul>
        <h2>{t.try}</h2>
        <Playground key={lang} lang={lang} compact />
        <SiteFooter lang={lang} />
      </main>
    </HomeLayout>
  );
}
