import type { Lang } from "@/lib/i18n";

const text = {
  en: { label: "For AI agents:", rules: "Mini-app rules" },
  ru: { label: "Для ИИ-агентов:", rules: "Правила мини-приложений" },
};

export function SiteFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="site-footer not-prose">
      <span>{text[lang].label}</span>
      <a href="/llms.txt">llms.txt</a>
      <a href="/llms-full.txt">llms-full.txt</a>
      <a href="/mini-app-rules.md">{text[lang].rules}</a>
    </footer>
  );
}
