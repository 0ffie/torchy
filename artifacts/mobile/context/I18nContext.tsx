import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { I18nManager, NativeModules, Platform } from "react-native";
import { type Language, type Translations, locales, isRTL } from "@/i18n";

const I18N_KEY = "torchy_language";

function getDeviceLanguage(): Language {
  let lang = "en";
  try {
    if (Platform.OS === "ios") {
      const settings = NativeModules.SettingsManager?.settings;
      lang =
        settings?.AppleLocale ||
        (settings?.AppleLanguages?.[0] ?? "en");
    } else if (Platform.OS === "android") {
      lang = NativeModules.I18nManager?.localeIdentifier ?? "en";
    } else {
      lang = navigator.language ?? "en";
    }
  } catch {}
  const code = lang.split(/[-_]/)[0].toLowerCase();
  const supported: Language[] = ["en", "ar", "es", "fr"];
  return supported.includes(code as Language) ? (code as Language) : "en";
}

interface I18nContextValue {
  language: Language;
  t: Translations;
  isRTL: boolean;
  setLanguage: (lang: Language) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be inside I18nProvider");
  return ctx;
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLang] = useState<Language>("en");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(I18N_KEY);
        const supported: Language[] = ["en", "ar", "es", "fr"];
        if (stored && supported.includes(stored as Language)) {
          setLang(stored as Language);
          I18nManager.allowRTL(true);
          I18nManager.forceRTL(isRTL(stored as Language));
        } else {
          const device = getDeviceLanguage();
          setLang(device);
          I18nManager.allowRTL(true);
          I18nManager.forceRTL(isRTL(device));
        }
      } catch {
        setLang("en");
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const setLanguage = useCallback(async (lang: Language) => {
    await AsyncStorage.setItem(I18N_KEY, lang);
    setLang(lang);
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(isRTL(lang));
  }, []);

  if (!ready) return null;

  return (
    <I18nContext.Provider
      value={{
        language,
        t: locales[language],
        isRTL: isRTL(language),
        setLanguage,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}
