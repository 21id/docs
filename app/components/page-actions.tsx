import { Check, Copy, FileText, Sparkles } from "lucide-react";
import { useState } from "react";
import { SITE, type Lang } from "@/lib/i18n";

const text = {
  en: { copy: "Copy page", copied: "Copied", view: "View Markdown", claude: "Open in Claude", chatgpt: "Open in ChatGPT", ask: "Read this page and help me with 21ID:" },
  ru: { copy: "Копировать страницу", copied: "Скопировано", view: "Markdown", claude: "Открыть в Claude", chatgpt: "Открыть в ChatGPT", ask: "Прочитай эту страницу и помоги мне с 21ID:" },
};

export function PageActions({ lang, markdownUrl }: { lang: Lang; markdownUrl: string }) {
  const t = text[lang];
  const [copied, setCopied] = useState(false);
  const prompt = encodeURIComponent(`${t.ask} ${SITE}${markdownUrl}`);
  const copy = async () => {
    const response = await fetch(markdownUrl);
    if (!response.ok) return;
    await navigator.clipboard.writeText(await response.text());
    setCopied(true);
    setTimeout(setCopied, 1500, false);
  };
  return (
    <div className="page-actions not-prose">
      <button type="button" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? t.copied : t.copy}</button>
      <a href={markdownUrl}><FileText />{t.view}</a>
      <a href={`https://claude.ai/new?q=${prompt}`} target="_blank" rel="noopener noreferrer"><Sparkles />{t.claude}</a>
      <a href={`https://chatgpt.com/?q=${prompt}`} target="_blank" rel="noopener noreferrer"><Sparkles />{t.chatgpt}</a>
    </div>
  );
}
