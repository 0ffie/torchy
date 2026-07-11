import en, { type Translations } from "./en";
import ar from "./ar";
import es from "./es";
import fr from "./fr";

export type Language = "en" | "ar" | "es" | "fr";

export const locales: Record<Language, Translations> = { en, ar, es, fr };

export const RTL_LANGUAGES: Language[] = ["ar"];
export const isRTL = (lang: Language) => RTL_LANGUAGES.includes(lang);

export const LOCALE_CODES: Record<Language, string> = {
  en: "en-US",
  ar: "ar-QA",
  es: "es-ES",
  fr: "fr-FR",
};

export type { Translations };
export default en;
