import { useCallback, useRef, useState } from "react";
import { LOCALE_CODES, type Language } from "@/i18n";

export type SpeechState = "idle" | "requesting" | "listening" | "processing" | "done" | "error";

interface Options {
  language: Language;
  onResult: (text: string) => void;
  onError?: (msg: string) => void;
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
      onError?.("Speech recognition is not supported in this browser.");
      setTimeout(() => setState("idle"), 2000);
      return;
    }

    // Inner function: create a recognition instance for a given locale.
    // Retries once with en-US on language-not-supported.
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
        let msg = "Could not recognize speech. Please try again.";
        if (event.error === "not-allowed") {
          msg = "Microphone permission denied. Please allow it in your browser settings.";
        } else if (event.error === "no-speech") {
          msg = "No speech detected. Please try again.";
        } else if (event.error === "network") {
          msg = "Network error. Please check your connection.";
        }
        setState("error");
        onError?.(msg);
        setTimeout(() => setState("idle"), 2000);
      };
      recognition.onend = () => {
        setState((prev: SpeechState) => (prev === "listening" ? "idle" : prev));
      };

      try {
        recognition.start();
      } catch {
        setState("error");
        onError?.("Speech recognition is not available on this device.");
        setTimeout(() => setState("idle"), 2000);
      }
    };

    run(locale);
  }, [state, locale, onResult, onError]);

  return { state, isListening: state === "listening", start, stop };
}
