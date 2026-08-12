/**
 * Native speech recognition hook using expo-audio (SDK 54) +
 * server-side Whisper transcription via POST /api/ai/transcribe.
 *
 * Works in Expo Go — does NOT depend on expo-speech-recognition,
 * which requires a custom development build.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  useAudioRecorder,
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
} from "expo-audio";
import Constants from "expo-constants";
import { useAuth } from "@/context/AuthContext";
import { BASE_URL } from "@/lib/api";
import { type Language } from "@/i18n";

export type SpeechState = "idle" | "requesting" | "listening" | "processing" | "done" | "error" | "expo-go";

/** True when the app is running inside Expo Go (storeClient). */
const IS_EXPO_GO = Constants.executionEnvironment === "storeClient";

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

const WHISPER_LANG: Record<Language, string> = {
  en: "en",
  ar: "ar",
  es: "es",
  fr: "fr",
  ur: "ur",
  zh: "zh",
  hi: "hi",
};

const MAX_RECORDING_MS = 60_000;

export function useSpeechRecognition({ language, onResult, onError }: Options) {
  const [state, setState] = useState<SpeechState>(IS_EXPO_GO ? "expo-go" : "idle");
  const { accessToken } = useAuth();

  // expo-audio SDK 54: recorder is created at hook level (not dynamically)
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const autoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const languageRef = useRef(language);
  const tokenRef = useRef(accessToken);
  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);
  const isRecordingRef = useRef(false);

  languageRef.current = language;
  tokenRef.current = accessToken;
  onResultRef.current = onResult;
  onErrorRef.current = onError;

  const clearAutoTimeout = useCallback(() => {
    if (autoTimeoutRef.current) {
      clearTimeout(autoTimeoutRef.current);
      autoTimeoutRef.current = null;
    }
  }, []);

  /** Stop recording, upload audio, and return the transcript. */
  const finishRecording = useCallback(async () => {
    clearAutoTimeout();
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;

    setState("processing");

    let uri: string | undefined;
    try {
      await recorder.stop();
      uri = recorder.uri ?? undefined;
    } catch {}

    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
    } catch {}

    try {
      if (!uri) throw new Error("No recording URI");

      const formData = new FormData();
      // React Native accepts { uri, type, name } as a "file" in FormData
      formData.append("audio", { uri, type: "audio/m4a", name: "recording.m4a" } as unknown as Blob);

      const langCode = WHISPER_LANG[languageRef.current] ?? "en";
      const headers: Record<string, string> = {};
      if (tokenRef.current) headers["Authorization"] = `Bearer ${tokenRef.current}`;

      const res = await fetch(`${BASE_URL}/api/ai/transcribe?language=${langCode}`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const body = await res.json() as { transcript: string };
      const transcript = body.transcript?.trim() ?? "";

      if (!transcript) {
        setState("error");
        onErrorRef.current?.("no-speech");
        setTimeout(() => setState("idle"), 2000);
        return;
      }

      onResultRef.current(transcript);
      setState("done");
      setTimeout(() => setState("idle"), 1200);
    } catch {
      setState("error");
      onErrorRef.current?.("network");
      setTimeout(() => setState("idle"), 2000);
    }
  }, [clearAutoTimeout, recorder]);

  /** Start recording. */
  const startRecording = useCallback(async () => {
    setState("requesting");

    try {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!granted) {
        setState("error");
        onErrorRef.current?.("not-allowed");
        setTimeout(() => setState("idle"), 2000);
        return;
      }

      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });

      await recorder.record();
      isRecordingRef.current = true;
      setState("listening");

      // Auto-stop after MAX_RECORDING_MS
      autoTimeoutRef.current = setTimeout(() => {
        void finishRecording();
      }, MAX_RECORDING_MS);
    } catch {
      setState("error");
      onErrorRef.current?.("audio-capture");
      setTimeout(() => setState("idle"), 2000);
    }
  }, [recorder, finishRecording]);

  /**
   * Toggle: starts recording when idle/error, stops and transcribes when listening.
   * No-op in Expo Go.
   */
  const start = useCallback(async () => {
    if (IS_EXPO_GO) return;
    if (state === "listening") {
      await finishRecording();
    } else if (state === "idle" || state === "error") {
      await startRecording();
    }
    // Ignore taps during requesting/processing/done
  }, [state, finishRecording, startRecording]);

  /** Hard cancel — discards current recording without transcribing. No-op in Expo Go. */
  const stop = useCallback(async () => {
    if (IS_EXPO_GO) return;
    clearAutoTimeout();

    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      try { await recorder.stop(); } catch {}
      try { await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }); } catch {}
    }

    setState("idle");
  }, [clearAutoTimeout, recorder]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAutoTimeout();
      if (isRecordingRef.current) {
        isRecordingRef.current = false;
        recorder.stop().catch(() => {});
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }).catch(() => {});
      }
    };
  }, [clearAutoTimeout, recorder]);

  return { state, isListening: state === "listening", start, stop };
}
