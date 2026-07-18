/**
 * Native speech recognition hook using expo-av (Audio.Recording) +
 * server-side Whisper transcription via POST /api/ai/transcribe.
 *
 * Works in Expo Go — does NOT depend on expo-speech-recognition,
 * which requires a custom development build.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Audio } from "expo-av";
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

const RECORDING_OPTIONS: Audio.RecordingOptions = {
  android: {
    extension: ".m4a",
    outputFormat: Audio.AndroidOutputFormat.MPEG_4,
    audioEncoder: Audio.AndroidAudioEncoder.AAC,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 64000,
  },
  ios: {
    extension: ".m4a",
    outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
    audioQuality: Audio.IOSAudioQuality.MEDIUM,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 64000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  web: {},
};

export function useSpeechRecognition({ language, onResult, onError }: Options) {
  // In Expo Go the native Audio.Recording API is available but we surface a
  // distinct "expo-go" state so the UI can show a clear, accurate explanation
  // rather than requesting mic permission and then silently failing.
  const [state, setState] = useState<SpeechState>(IS_EXPO_GO ? "expo-go" : "idle");
  const { accessToken } = useAuth();

  // Use refs for values that change but shouldn't cause the callback to be recreated
  const recordingRef = useRef<Audio.Recording | null>(null);
  const autoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const languageRef = useRef(language);
  const tokenRef = useRef(accessToken);
  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);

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
    const rec = recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;

    setState("processing");

    try {
      await rec.stopAndUnloadAsync();
    } catch {}

    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    } catch {}

    try {
      const uri = rec.getURI();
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
  }, [clearAutoTimeout]);

  /** Start recording. */
  const startRecording = useCallback(async () => {
    setState("requesting");

    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== "granted") {
        setState("error");
        onErrorRef.current?.("not-allowed");
        setTimeout(() => setState("idle"), 2000);
        return;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync(RECORDING_OPTIONS);
      await recording.startAsync();

      recordingRef.current = recording;
      setState("listening");

      // Auto-stop after MAX_RECORDING_MS
      autoTimeoutRef.current = setTimeout(() => {
        finishRecording();
      }, MAX_RECORDING_MS);
    } catch {
      setState("error");
      onErrorRef.current?.("audio-capture");
      setTimeout(() => setState("idle"), 2000);
    }
  }, [finishRecording]);

  /**
   * Toggle: starts recording when idle/error, or stops and transcribes when listening.
   * Cancels silently when in requesting/processing state.
   * No-op in Expo Go — the UI handles the explanation via showExpoGoModal.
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

  /** Hard cancel — discards the current recording without transcribing. No-op in Expo Go. */
  const stop = useCallback(async () => {
    if (IS_EXPO_GO) return;
    clearAutoTimeout();
    const rec = recordingRef.current;
    recordingRef.current = null;

    if (rec) {
      try { await rec.stopAndUnloadAsync(); } catch {}
      try { await Audio.setAudioModeAsync({ allowsRecordingIOS: false }); } catch {}
    }

    setState("idle");
  }, [clearAutoTimeout]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearAutoTimeout();
      const rec = recordingRef.current;
      recordingRef.current = null;
      if (rec) {
        rec.stopAndUnloadAsync().catch(() => {});
        Audio.setAudioModeAsync({ allowsRecordingIOS: false }).catch(() => {});
      }
    };
  }, [clearAutoTimeout]);

  return { state, isListening: state === "listening", start, stop };
}
