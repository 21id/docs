import type { Lang } from "../i18n";

const en = {
  run: "Run", reset: "Reset", copy: "Copy code", copied: "Copied", share: "Share link", shared: "Link copied", tooLarge: "The code is too large to share.",
  open: "Open in playground", preset: "Example", signin: "Sign-in button", profile: "Profile card", notes: "Notes with a database", consent: "Consent",
  preview: "Page", console: "Console", emptyConsole: "console.log output appears here.", clear: "Clear",
  theme: "Dark app theme", closed: "The mini-app asked to close.", reopen: "Open again",
  linkTitle: "Open this link?", linkGo: "Open", cancel: "Cancel", allow: "Allow", consentTitle: "My app wants access",
  consentNote: "This imitates the 21ID consent screen. The student and data are made up.",
  sharedNote: "This code came from a link. Read it before you run it.", badLink: "The link does not contain readable code.",
  hint: "Ctrl or ⌘ + Enter runs the code. The page runs in a sandbox with a made-up student and no network.",
  required: "required",
};

const ru: typeof en = {
  run: "Запустить", reset: "Сбросить", copy: "Копировать код", copied: "Скопировано", share: "Ссылка на код", shared: "Ссылка скопирована", tooLarge: "Код слишком большой для ссылки.",
  open: "Открыть в песочнице кода", preset: "Пример", signin: "Кнопка входа", profile: "Карточка профиля", notes: "Заметки с базой данных", consent: "Согласие",
  preview: "Страница", console: "Консоль", emptyConsole: "Здесь появится вывод console.log.", clear: "Очистить",
  theme: "Тёмная тема приложения", closed: "Мини-приложение попросило закрыть его.", reopen: "Открыть снова",
  linkTitle: "Открыть эту ссылку?", linkGo: "Открыть", cancel: "Отмена", allow: "Разрешить", consentTitle: "Приложение «My app» просит доступ",
  consentNote: "Это имитация экрана согласия 21ID. Студент и данные выдуманы.",
  sharedNote: "Этот код пришёл по ссылке. Прочитайте его перед запуском.", badLink: "В ссылке нет читаемого кода.",
  hint: "Ctrl или ⌘ + Enter запускает код. Страница работает в изоляции: студент выдуман, сети нет.",
  required: "обязательно",
};

export const strings: Record<Lang, typeof en> = { en, ru };
