import { defineI18nUI } from "fumadocs-ui/i18n";
import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { Code2, LayoutGrid, TerminalSquare } from "lucide-react";
import { HeaderAuth } from "@/components/header-auth";
import { i18n, type Lang } from "./i18n";

const labels = {
  en: { playground: "Playground", console: "Sandbox console", studio: "Studio" },
  ru: { playground: "Песочница кода", console: "Тестовый вход", studio: "Студия" },
};

export const i18nUI = defineI18nUI(i18n, {
  en: { displayName: "English" },
  ru: {
    displayName: "Русский",
    "Search(search dialog)": "Поиск",
    "Search(search trigger)": "Поиск",
    "Open Search(search trigger)(aria-label)": "Открыть поиск",
    "Close Search(search dialog)(aria-label)": "Закрыть поиск",
    "No results found(search dialog)": "Ничего не найдено",
    "On this page(table of contents)": "На этой странице",
    "No Headings(table of contents)": "Нет разделов",
    "Next Page(pagination)": "Дальше",
    "Previous Page(pagination)": "Назад",
    "Choose a language(language switcher)": "Выберите язык",
    "Language(language switcher)": "Язык",
    "Copy Text(code block)(aria-label)": "Копировать",
    "Copied Text(code block)(aria-label)": "Скопировано",
    "Light(theme switcher)(aria-label)": "Светлая",
    "Dark(theme switcher)(aria-label)": "Тёмная",
    "System(theme switcher)(aria-label)": "Как в системе",
    "Open Sidebar(aria-label)": "Открыть меню",
    "Close Sidebar(aria-label)": "Закрыть меню",
    "Skip to Content(skip link)": "К содержимому",
    "Theme(site menu)": "Тема",
  },
});

function Logo() {
  return <img className="logo" src="/brand/21id-blue.svg" alt="21ID" width="49" height="24" />;
}

export function baseOptions(lang: Lang): BaseLayoutProps {
  return {
    nav: { title: <Logo />, url: `/${lang}`, children: <HeaderAuth lang={lang} /> },
    links: [
      { text: labels[lang].playground, url: `/${lang}/playground`, icon: <Code2 /> },
      { text: labels[lang].console, url: `/${lang}/console`, icon: <TerminalSquare /> },
      { text: labels[lang].studio, url: `/${lang}/studio`, icon: <LayoutGrid /> },
    ],
  };
}
