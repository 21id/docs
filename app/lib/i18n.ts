import { defineI18n } from "fumadocs-core/i18n";

export const i18n = defineI18n({ languages: ["en", "ru"], defaultLanguage: "en", hideLocale: "never", parser: "dot" });
export type Lang = (typeof i18n.languages)[number];
export const asLang = (value: string | undefined): Lang => {
  if (value === "en" || value === "ru") return value;
  throw new Response("Not found", { status: 404 });
};
export const SITE = "https://docs.21id.uz";
