import { useCallback, useRef, useState } from "react";
import { LOCALE_CODES, type Language } from "@/i18n";

export type SpeechState = "idle" | "requesting" | "listening" | "processing" | "done" | "error" | "expo-go";
export type SpeechErrorCode =
  | "not-allowed"
  | "service-not-allowed"
  | "no-speech"
  | "network"
  | "audio-capture"
  | "unavailable"
  | "unknown";

interface Options {
  language: Language;
  onResult: (text: string) => void;
  onError?: (code: SpeechErrorCode) => void;
}

export function useSpeechRecognition({ language, onResult, onError }: Options) {
  const [state, setState] = useState<SpeechState>("idle");
  const recognitionRef = useRef<any>(null);
  const locale = LOCALE_CODES[language];
  const retriedRef = useRef(false);

  const stop = useCallback(() => {
    try { recognitionRef.current?.stop(); } catch {}
    setState("idle");
  }, []);

  const start = useCallback(() => {
    if (state !== "idle" && state !== "error") return;
    retriedRef.current = false;

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setState("error");
      onError?.("unavailable");
      setTimeout(() => setState("idle"), 2000);
      return;
    }

    const run = (targetLocale: string) => {
      const recognition = new SpeechRecognition();
      recognition.lang = targetLocale;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognitionRef.current = recognition;

      recognition.onstart = () => setState("listening");
      recognition.onresult = (event: any) => {
        const transcript: string = event.results[0][0].transcript;
        setState("processing");
        setTimeout(() => {
          onResult(transcript);
          setState("done");
          setTimeout(() => setState("idle"), 1200);
        }, 300);
      };
      recognition.onerror = (event: any) => {
        if (event.error === "language-not-supported" && !retriedRef.current) {
          retriedRef.current = true;
          setState("requesting");
          run("en-US");
          return;
        }
        let code: SpeechErrorCode = "unknown";
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          code = event.error as SpeechErrorCode;
        } else if (event.error === "no-speech") {
          code = "no-speech";
        } else if (event.error === "network") {
          code = "network";
        } else if (event.error === "audio-capture") {
          code = "audio-capture";
        }
        setState("error");
        onError?.(code);
        setTimeout(() => setState("idle"), 2000);
      };
      recognition.onend = () => {
        setState((prev: SpeechState) => (prev === "listening" ? "idle" : prev));
      };

      try {
        recognition.start();
      } catch {
        setState("error");
        onError?.("unavailable");
        setTimeout(() => setState("idle"), 2000);
      }
    };

    run(locale);
  }, [state, locale, onResult, onError]);

  return { state, isListening: state === "listening", start, stop };
}
