import en, { type Translations } from "./en";
import ar from "./ar";
import es from "./es";
import fr from "./fr";
import ur from "./ur";
import zh from "./zh";
import hi from "./hi";

export type Language = "en" | "ar" | "es" | "fr" | "ur" | "zh" | "hi";

export const locales: Record<Language, Translations> = { en, ar, es, fr, ur, zh, hi };

export const RTL_LANGUAGES: Language[] = ["ar", "ur"];
export const isRTL = (lang: Language) => RTL_LANGUAGES.includes(lang);

export const LOCALE_CODES: Record<Language, string> = {
  en: "en-US",
  ar: "ar-QA",
  es: "es-ES",
  fr: "fr-FR",
  ur: "ur-PK",
  zh: "zh-CN",
  hi: "hi-IN",
};

export const LANGUAGE_LABELS: Record<Language, { native: string; flag: string }> = {
  en: { native: "English",  flag: "🇬🇧" },
  ar: { native: "العربية",  flag: "🇸🇦" },
  es: { native: "Español",  flag: "🇪🇸" },
  fr: { native: "Français", flag: "🇫🇷" },
  ur: { native: "اردو",     flag: "🇵🇰" },
  zh: { native: "中文",      flag: "🇨🇳" },
  hi: { native: "हिन्दी",   flag: "🇮🇳" },
};

export type { Translations };
export default en;
