---
name: Speech recognition platform split
description: How useSpeechRecognition is split across native and web platforms in Torchy
---

## Rule
Use Metro's platform extension resolution: `.native.ts` for device, `.ts` for web. Never put both implementations in one file.

## Files
- `artifacts/mobile/hooks/useSpeechRecognition.native.ts` — uses `expo-speech-recognition`
- `artifacts/mobile/hooks/useSpeechRecognition.ts` — uses `window.SpeechRecognition` (Web Speech API)

## Native hook: Expo Go caveat
`expo-speech-recognition` requires a native build (development build or standalone). It is NOT available in Expo Go. The `.native.ts` hook lazy-loads via dynamic `import("expo-speech-recognition")` inside a try/catch so the app doesn't crash in Expo Go — it falls back to an Alert explaining a dev build is needed.

## Hook API
```ts
const { isListening, startListening, stopListening, transcript, error } = useSpeechRecognition({ language?: string });
```
- `language` — BCP-47 locale string (pass from I18nContext `LOCALE_CODES[language]`)
- `transcript` — recognized text (streamed on native, final on web)
- `error` — string or null

## Home screen wiring
The mic button in `app/(tabs)/index.tsx`:
- Animates a pulse ring while `isListening`
- Calls `stopListening()` on second tap
- On `transcript` update, sets the input text (so the user can review before sending)
- Shows an Alert on `error`
- Passes `language` from `useI18n()` → `LOCALE_CODES[language]`

**Why:** Dynamic import avoids Metro requiring the native module at bundle time, so the web preview and Expo Go both work without a native build.
