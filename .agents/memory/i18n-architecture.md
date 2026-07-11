---
name: Torchy i18n architecture
description: How multi-language support (en/ar/es/fr) and RTL are wired in the mobile app
---

## Rule
I18nProvider must be the **outermost** provider in `_layout.tsx` — it wraps QueryClientProvider, AuthProvider, TorchyProvider, BusinessProvider, and ProfileProvider.

## Structure
- `artifacts/mobile/i18n/{en,ar,es,fr}.ts` — typed translation objects (all share the same shape, inferred from `en.ts`)
- `artifacts/mobile/i18n/index.ts` — exports `Language` union type, `LOCALE_CODES` map, `RTL_LANGUAGES` set, and `translations` record
- `artifacts/mobile/context/I18nContext.tsx` — `I18nProvider` + `useI18n()` hook

## Hook API
```ts
const { t, language, isRTL, setLanguage } = useI18n();
```
- `t` — full translation object for the current language
- `language` — current `Language` ("en" | "ar" | "es" | "fr")
- `isRTL` — boolean, true for Arabic
- `setLanguage(lang)` — persists to AsyncStorage, calls `I18nManager.forceRTL`, requires app reload for full RTL effect

## RTL
`I18nManager.forceRTL(true/false)` is called on language change. On web, `rtl` is not supported by RN — no-op there.

## Language settings screen
`app/profile/language-settings.tsx` calls BOTH `setLanguage(lang)` (I18nContext) and `updateSettings({ language: lang })` (ProfileContext) so the selection is reflected in both state trees and in profile stats.

## ProfileContext sync
`ProfileContext` `language` field expanded to `"en" | "ar" | "es" | "fr"`. The canonical source of truth for language is `I18nContext` (AsyncStorage key `@torchy_language`); ProfileContext is a secondary reflection used by other settings logic.

**Why:** Needed two separate stores because ProfileContext predated i18n. Both must be updated on language change to keep language picker value and actual rendering language in sync.
