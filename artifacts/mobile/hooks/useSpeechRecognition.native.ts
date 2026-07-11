import { useCallback, useEffect, useRef, useState } from "react";
import { LOCALE_CODES, type Language } from "@/i18n";

export type SpeechState = "idle" | "requesting" | "listening" | "processing" | "done" | "error";

interface Options {
  language: Language;
  onResult: (text: string) => void;
  onError?: (msg: string) => void;
}

async function loadModule() {
  try {
    return await import("expo-speech-recognition");
  } catch {
    return null;
  }
}

export function useSpeechRecognition({ language, onResult, onError }: Options) {
  const [state, setState] = useState<SpeechState>("idle");
  const locale = LOCALE_CODES[language];
  const pendingResult = useRef<string | null>(null);
  const moduleRef = useRef<Awaited<ReturnType<typeof loadModule>> | null | "unloaded">("unloaded");
  const listenersRef = useRef<Array<{ remove: () => void }>>([]);
  const retriedRef = useRef(false);

  const getModule = useCallback(async () => {
    if (moduleRef.current !== "unloaded") return moduleRef.current;
    const mod = await loadModule();
    moduleRef.current = mod;
    return mod;
  }, []);

  const stop = useCallback(async () => {
    const mod = await getModule();
    if (mod) {
      try { mod.ExpoSpeechRecognitionModule.stop(); } catch {}
    }
    setState("idle");
  }, [getModule]);

  const start = useCallback(async () => {
    if (state !== "idle" && state !== "error") return;
    retriedRef.current = false;
    setState("requesting");

    const mod = await getModule();
    if (!mod) {
      setState("error");
      onError?.("Speech recognition requires a custom development build. Please use the web version.");
      setTimeout(() => setState("idle"), 3000);
      return;
    }

    const { ExpoSpeechRecognitionModule } = mod;

    try {
      const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!granted) {
        setState("error");
        onError?.("Microphone permission denied. Please enable it in Settings.");
        setTimeout(() => setState("idle"), 2000);
        return;
      }
    } catch {
      setState("error");
      onError?.("Could not request microphone permission.");
      setTimeout(() => setState("idle"), 2000);
      return;
    }

    // Inner function: attach listeners and start for a given locale.
    // Called once with the user's locale; retried once with en-US on language-not-supported.
    const run = (targetLocale: string) => {
      listenersRef.current.forEach((l) => l.remove());
      listenersRef.current = [];

      const startSub = ExpoSpeechRecognitionModule.addListener("start", () => {
        setState("listening");
      });
      const resultSub = ExpoSpeechRecognitionModule.addListener("result", (event: any) => {
        if (event.isFinal) {
          pendingResult.current = event.results?.[0]?.transcript ?? "";
        }
      });
      const endSub = ExpoSpeechRecognitionModule.addListener("end", () => {
        if (pendingResult.current !== null) {
          const text = pendingResult.current;
          pendingResult.current = null;
          setState("processing");
          setTimeout(() => {
            onResult(text);
            setState("done");
            setTimeout(() => setState("idle"), 1200);
          }, 200);
        } else {
          setState((prev: SpeechState) => (prev === "listening" ? "idle" : prev));
        }
      });
      const errorSub = ExpoSpeechRecognitionModule.addListener("error", (event: any) => {
        if (event.error === "language-not-supported" && !retriedRef.current) {
          retriedRef.current = true;
          setState("requesting");
          run("en-US");
          return;
        }
        let msg = "Could not recognize speech. Please try again.";
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          msg = "Microphone permission denied. Please enable it in Settings.";
        } else if (event.error === "no-speech") {
          msg = "No speech detected. Please try again.";
        } else if (event.error === "network") {
          msg = "Network error. Please check your connection.";
        } else if (event.error === "audio-capture") {
          msg = "Microphone is unavailable. Please check your device.";
        }
        setState("error");
        onError?.(msg);
        setTimeout(() => setState("idle"), 2000);
      });

      listenersRef.current = [startSub, resultSub, endSub, errorSub];

      try {
        ExpoSpeechRecognitionModule.start({ lang: targetLocale, continuous: false, interimResults: false });
      } catch {
        setState("error");
        onError?.("Speech recognition is not available on this device.");
        setTimeout(() => setState("idle"), 2000);
      }
    };

    run(locale);
  }, [state, locale, onResult, onError, getModule]);

  useEffect(() => {
    return () => {
      listenersRef.current.forEach((l) => l.remove());
      listenersRef.current = [];
      getModule().then((mod) => {
        if (mod) {
          try { mod.ExpoSpeechRecognitionModule.stop(); } catch {}
        }
      });
    };
  }, [getModule]);

  return { state, isListening: state === "listening", start, stop };
}
