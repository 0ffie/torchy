/**
 * chat.tsx — Torchy chat screen
 *
 * Root causes fixed in this version:
 *
 * 1. Take Photo / Choose from Library did nothing:
 *    The attachment sheet used animationType="fade". When setShowAttachSheet(false)
 *    fired, iOS kept the native UIViewController alive during the ~300ms fade, so
 *    launchCameraAsync / launchImageLibraryAsync silently failed. Fix: changed to
 *    animationType="none" (instant dismiss) so the picker can present immediately.
 *
 * 2. Microphone Continue did nothing:
 *    All recording code used expo-av (Audio.requestPermissionsAsync, new Audio.Recording,
 *    Audio.setAudioModeAsync) which are deprecated in SDK 54 and return incorrect
 *    results or fail silently in Expo Go. Fix: switched entirely to expo-audio hooks
 *    (useAudioRecorder, useAudioPlayer, requestRecordingPermissionsAsync).
 *    The explainer modal also used animationType="fade" — same native-modal blocking
 *    issue as (1). Fix: animationType="none" there too.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  InteractionManager,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import {
  useAudioRecorder,
  useAudioRecorderState,
  useAudioPlayer,
  useAudioPlayerStatus,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
  RecordingPresets,
} from "expo-audio";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient, BASE_URL } from "@/lib/api";
import Colors from "@/constants/colors";

// ── Constants ─────────────────────────────────────────────────────────────────

const AUDIO_PERM_KEY = "torchy_chat_audio_perm_asked";
const MAX_REC_MS = 120_000; // 2-minute max

// ── Interfaces ────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: "customer" | "business";
  type: "text" | "image" | "location" | "audio";
  body: string | null;
  imageUrl: string | null;
  audioUrl: string | null;
  audioDurationMs: number | null;
  locationLat: string | null;
  locationLng: string | null;
  locationLabel: string | null;
  readAt: string | null;
  createdAt: string;
}

interface PendingImage {
  uri: string;
  mimeType: string;
  fileName: string;
}

interface PendingAudio {
  uri: string;
  durationMs: number;
}

interface PendingLocation {
  latitude: number;
  longitude: number;
  label: string;
}

// ── Dev-only diagnostic log ───────────────────────────────────────────────────

function dlog(label: string, data?: unknown) {
  if (__DEV__) {
    // eslint-disable-next-line no-console
    console.log(`[CHAT] ${label}`, data ?? "");
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

function getFileUrl(urlPath: string): string {
  return urlPath.startsWith("http") ? urlPath : `${BASE_URL}${urlPath}`;
}

/** Only attach our bearer token for requests to our own server. */
function ownHeaders(url: string, token: string | null): Record<string, string> | undefined {
  if (!token) return undefined;
  if (url.startsWith("/") || url.startsWith(BASE_URL)) return { Authorization: `Bearer ${token}` };
  return undefined;
}

function openMaps(lat: string, lng: string, label: string) {
  const q = encodeURIComponent(label || `${lat},${lng}`);
  const url =
    Platform.OS === "ios"
      ? `maps:?q=${q}&ll=${lat},${lng}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${q})`;
  Linking.canOpenURL(url).then((ok) => Linking.openURL(ok ? url : `https://maps.google.com/?q=${lat},${lng}`));
}

// ── Audio Bubble ─────────────────────────────────────────────────────────────

/**
 * Presentational bubble for voice messages.
 * Playback is driven by the parent screen's centralized AudioPlayer so that
 * only one message plays at a time across the list.
 */
function AudioBubble({
  msg,
  isMine,
  isPlaying,
  progressFraction,
  onPress,
}: {
  msg: ChatMessage;
  isMine: boolean;
  isPlaying: boolean;
  progressFraction: number;     // 0–1
  onPress: () => void;
}) {
  const durationMs = msg.audioDurationMs ?? 0;
  const posMs = Math.round(progressFraction * durationMs);
  const timeLabel = isPlaying && posMs > 0 ? fmtDuration(posMs) : fmtDuration(durationMs);

  return (
    <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
      <Pressable
        onPress={onPress}
        style={[styles.audioBubble, isMine ? styles.abMine : styles.abTheirs]}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause voice message" : "Play voice message"}
      >
        <View style={[styles.audioPlayBtn, isMine ? styles.apbMine : styles.apbTheirs]}>
          <Feather name={isPlaying ? "pause" : "play"} size={16} color={isMine ? Colors.light.primary : "#fff"} />
        </View>
        <View style={styles.audioInfo}>
          <View style={[styles.audioTrack, isMine ? styles.atMine : styles.atTheirs]}>
            <View
              style={[
                styles.audioFill,
                {
                  width: `${Math.round(progressFraction * 100)}%` as any,
                  backgroundColor: isMine ? "rgba(255,255,255,0.9)" : Colors.light.primary,
                },
              ]}
            />
          </View>
          <Text style={[styles.audioDuration, isMine ? styles.adMine : styles.adTheirs]}>{timeLabel}</Text>
        </View>
        <Feather name="mic" size={13} color={isMine ? "rgba(255,255,255,0.55)" : Colors.light.mutedForeground} style={{ marginLeft: 4 }} />
      </Pressable>
      <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
        {formatTime(msg.createdAt)}
        {isMine && msg.readAt ? <Text style={{ color: Colors.light.primary }}> ✓</Text> : null}
      </Text>
    </View>
  );
}

// ── Message Bubble ────────────────────────────────────────────────────────────

function MessageBubble({
  msg,
  isMine,
  accessToken,
  onOpenImage,
  // audio playback props — only used for type==="audio"
  isAudioPlaying,
  audioProgressFraction,
  onPlayAudio,
}: {
  msg: ChatMessage;
  isMine: boolean;
  accessToken: string | null;
  onOpenImage: (url: string) => void;
  isAudioPlaying: boolean;
  audioProgressFraction: number;
  onPlayAudio: () => void;
}) {
  if (msg.type === "audio") {
    return (
      <AudioBubble
        msg={msg}
        isMine={isMine}
        isPlaying={isAudioPlaying}
        progressFraction={audioProgressFraction}
        onPress={onPlayAudio}
      />
    );
  }

  if (msg.type === "image" && msg.imageUrl) {
    const fullUrl = getFileUrl(msg.imageUrl);
    return (
      <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
        <Pressable
          onPress={() => onOpenImage(fullUrl)}
          style={({ pressed }) => [styles.imgWrap, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Image source={{ uri: fullUrl, headers: ownHeaders(fullUrl, accessToken) }} style={styles.imgThumb} contentFit="cover" transition={200} />
          <View style={styles.imgIcon}><Feather name="maximize-2" size={14} color="#fff" /></View>
        </Pressable>
        <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
          {formatTime(msg.createdAt)}
          {isMine && msg.readAt ? <Text style={{ color: Colors.light.primary }}> ✓</Text> : null}
        </Text>
      </View>
    );
  }

  if (msg.type === "location" && msg.locationLat && msg.locationLng) {
    return (
      <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
        <Pressable
          onPress={() => openMaps(msg.locationLat!, msg.locationLng!, msg.locationLabel ?? "")}
          style={({ pressed }) => [styles.locCard, isMine && styles.locCardMine, { opacity: pressed ? 0.9 : 1 }]}
        >
          <View style={styles.locIcon}><Feather name="map-pin" size={20} color={isMine ? "#fff" : Colors.light.primary} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.locLabel, isMine && styles.locLabelMine]} numberOfLines={2}>
              {msg.locationLabel || `${parseFloat(msg.locationLat).toFixed(4)}, ${parseFloat(msg.locationLng).toFixed(4)}`}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Text style={[styles.openMaps, isMine && styles.openMapsMine]}>Open in Maps</Text>
              <Feather name="arrow-up-right" size={12} color={isMine ? "rgba(255,255,255,0.8)" : Colors.light.primary} />
            </View>
          </View>
        </Pressable>
        <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
          {formatTime(msg.createdAt)}
          {isMine && msg.readAt ? <Text style={{ color: Colors.light.primary }}> ✓</Text> : null}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={[styles.bubbleText, isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs]}>{msg.body ?? ""}</Text>
      </View>
      <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
        {formatTime(msg.createdAt)}
        {isMine && msg.readAt ? <Text style={{ color: Colors.light.primary }}> ✓</Text> : null}
      </Text>
    </View>
  );
}

// ── Chat Screen ───────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const { conversationId, jobId, offerId, otherPartyName } = useLocalSearchParams<{
    conversationId?: string;
    jobId?: string;
    offerId?: string;
    otherPartyName?: string;
  }>();

  const messagesEndpoint = conversationId
    ? `/conversations/${conversationId}/messages`
    : jobId
    ? `/jobs/${jobId}/messages`
    : offerId
    ? `/offers/${offerId}/messages`
    : null;

  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, accessToken } = useAuth();
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  // ── Message list ─────────────────────────────────────────────────────────
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const isMountedRef = useRef(true);

  // ── Image attachment ─────────────────────────────────────────────────────
  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  // Ref prevents double-taps from launching two pickers simultaneously
  const mediaActionInProgress = useRef(false);

  // ── Location ─────────────────────────────────────────────────────────────
  const [pendingLocation, setPendingLocation] = useState<PendingLocation | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);
  const cancelLocationRef = useRef(false);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);

  // ── Voice recording (expo-audio) ─────────────────────────────────────────
  // useAudioRecorder must be called unconditionally at the top level.
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  // useAudioRecorderState polls every 250ms so the timer stays smooth.
  const recorderState = useAudioRecorderState(recorder, 250);

  const [showAudioExplainer, setShowAudioExplainer] = useState(false);
  const [pendingAudio, setPendingAudio] = useState<PendingAudio | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [audioUploadFailed, setAudioUploadFailed] = useState(false);
  const [audioPermAsked, setAudioPermAsked] = useState(false);

  // ── Voice message playback (expo-audio) ─────────────────────────────────
  // A single centralized player so only one message ever plays at once.
  const audioPlayer = useAudioPlayer();
  const audioPlayerStatus = useAudioPlayerStatus(audioPlayer);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);

  // ── Misc ─────────────────────────────────────────────────────────────────
  const [viewingImageUrl, setViewingImageUrl] = useState<string | null>(null);

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true;
    AsyncStorage.getItem(AUDIO_PERM_KEY).then((v) => { if (v === "true") setAudioPermAsked(true); });

    return () => {
      isMountedRef.current = false;
      locationSubRef.current?.remove();
      locationSubRef.current = null;
      // Stop any in-progress recording on unmount
      if (recorderState.isRecording) {
        recorder.stop().catch(() => {});
      }
      // Stop playback when leaving the screen
      audioPlayer.pause();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-stop recording at 2-minute limit
  useEffect(() => {
    if (recorderState.isRecording && recorderState.durationMillis >= MAX_REC_MS) {
      handleStopRecording(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorderState.durationMillis]);

  // Reset playingMsgId when track finishes naturally
  useEffect(() => {
    if (
      playingMsgId !== null &&
      audioPlayerStatus.isLoaded &&
      !audioPlayerStatus.playing &&
      audioPlayerStatus.duration > 0 &&
      audioPlayerStatus.currentTime >= audioPlayerStatus.duration - 0.15
    ) {
      setPlayingMsgId(null);
    }
  }, [audioPlayerStatus, playingMsgId]);

  // ── Message fetching ──────────────────────────────────────────────────────

  const fetchMessages = useCallback(async (token: string) => {
    if (!messagesEndpoint) return;
    const api = buildApiClient(token);
    try {
      const data = await api.get<ChatMessage[]>(messagesEndpoint);
      if (isMountedRef.current) setMessages(data);
    } catch (_) {}
  }, [messagesEndpoint]);

  useEffect(() => {
    if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
    if (!messagesEndpoint) { setIsLoading(false); setLoadError(false); return; }
    if (!accessToken) return;
    setIsLoading(true);
    setLoadError(false);
    loadTimeoutRef.current = setTimeout(() => { setIsLoading(false); setLoadError(true); }, 12000);
    fetchMessages(accessToken).finally(() => {
      if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
      if (isMountedRef.current) setIsLoading(false);
    });
    const interval = setInterval(() => { if (accessTokenRef.current) fetchMessages(accessTokenRef.current); }, 5000);
    return () => { clearInterval(interval); if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current); };
  }, [accessToken, messagesEndpoint, fetchMessages]);

  useEffect(() => {
    if (messages.length > 0) setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 80);
  }, [messages.length]);

  // ── Text message ──────────────────────────────────────────────────────────

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (!text || !accessToken || !messagesEndpoint || isSending) return;
    setIsSending(true);
    setInputText("");
    const api = buildApiClient(accessToken);
    try {
      const sent = await api.post<ChatMessage>(messagesEndpoint, { type: "text", body: text });
      setMessages((prev) => [...prev, sent]);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (_) { setInputText(text); }
    finally { setIsSending(false); }
  }, [inputText, accessToken, messagesEndpoint, isSending]);

  // ── Camera ────────────────────────────────────────────────────────────────
  //
  // FIX: The attachment sheet MUST be fully dismissed before launchCameraAsync
  // can present. Using animationType="none" on the Modal gives an instant
  // dismiss; we then use InteractionManager to wait for the JS flush before
  // calling the native picker. No arbitrary setTimeout needed.

  function handleTakePhoto() {
    dlog("ATTACHMENT_TAKE_PHOTO_PRESSED");
    if (mediaActionInProgress.current) return;
    mediaActionInProgress.current = true;
    setShowAttachSheet(false); // Modal is animationType="none" → instant dismiss

    // Wait for all pending interactions (JS flush + layout) to complete
    InteractionManager.runAfterInteractions(async () => {
      try {
        let perm = await ImagePicker.getCameraPermissionsAsync();
        dlog("CAMERA_PERMISSION_RESULT", perm);

        if (perm.status !== "granted" && perm.canAskAgain) {
          perm = await ImagePicker.requestCameraPermissionsAsync();
          dlog("CAMERA_PERMISSION_RESULT (after request)", perm);
        }

        if (perm.status !== "granted") {
          if (!perm.canAskAgain) {
            Alert.alert(
              "Camera access is off",
              "Enable camera access in Settings to take and send a photo.",
              [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]
            );
          }
          return;
        }

        dlog("CAMERA_LAUNCH_STARTED");
        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"] as any,
          quality: 0.8,
          allowsEditing: false,
        });
        dlog("CAMERA_RESULT", result.canceled ? "canceled" : "asset received");

        if (result.canceled) return;
        const asset = result.assets?.[0];
        if (!asset?.uri) throw new Error("CAMERA_RETURNED_NO_ASSET");

        setPendingImage({
          uri: asset.uri,
          mimeType: asset.mimeType ?? "image/jpeg",
          fileName: asset.fileName ?? "photo.jpg",
        });
      } catch (err) {
        console.error("TAKE_PHOTO_FAILED", err);
        Alert.alert("Camera unavailable", "Torchy could not open the camera. Please try again.");
      } finally {
        mediaActionInProgress.current = false;
      }
    });
  }

  // ── Photo Library ─────────────────────────────────────────────────────────
  //
  // FIX: Same root cause as Take Photo. Instant modal dismiss + InteractionManager.

  function handleChooseFromLibrary() {
    dlog("ATTACHMENT_LIBRARY_PRESSED");
    if (mediaActionInProgress.current) return;
    mediaActionInProgress.current = true;
    setShowAttachSheet(false);

    InteractionManager.runAfterInteractions(async () => {
      try {
        let perm = await ImagePicker.getMediaLibraryPermissionsAsync();
        dlog("LIBRARY_PERMISSION_RESULT", perm);

        if (perm.status !== "granted" && perm.canAskAgain) {
          perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          dlog("LIBRARY_PERMISSION_RESULT (after request)", perm);
        }

        if (perm.status !== "granted") {
          if (!perm.canAskAgain) {
            Alert.alert(
              "Photo access is off",
              "Enable photo access in Settings to attach an existing image.",
              [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]
            );
          }
          return;
        }

        dlog("LIBRARY_LAUNCH_STARTED");
        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"] as any,
          allowsMultipleSelection: false,
          quality: 0.8,
        });
        dlog("LIBRARY_RESULT", result.canceled ? "canceled" : "asset received");

        if (result.canceled) return;
        const asset = result.assets?.[0];
        if (!asset?.uri) throw new Error("PHOTO_LIBRARY_RETURNED_NO_ASSET");

        setPendingImage({
          uri: asset.uri,
          mimeType: asset.mimeType ?? "image/jpeg",
          fileName: asset.fileName ?? "photo.jpg",
        });
      } catch (err) {
        console.error("PHOTO_LIBRARY_FAILED", err);
        Alert.alert("Photos unavailable", "Torchy could not open your photo library. Please try again.");
      } finally {
        mediaActionInProgress.current = false;
      }
    });
  }

  async function doUploadAndSend() {
    if (!pendingImage || !accessToken || !messagesEndpoint) return;
    setIsUploading(true);
    setUploadFailed(false);
    try {
      const api = buildApiClient(accessToken);
      const formData = new FormData();
      formData.append("file", { uri: pendingImage.uri, type: pendingImage.mimeType, name: pendingImage.fileName } as any);
      const { url } = await api.uploadFile<{ url: string }>("/upload", formData);
      const sent = await api.post<ChatMessage>(messagesEndpoint, { type: "image", imageUrl: url });
      setMessages((prev) => [...prev, sent]);
      setPendingImage(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setUploadFailed(true);
    } finally {
      setIsUploading(false);
    }
  }

  // ── Microphone permission & recording (expo-audio) ────────────────────────
  //
  // FIX: All expo-av Audio.* calls replaced with expo-audio equivalents.
  // expo-audio's requestRecordingPermissionsAsync() is the correct API for
  // SDK 54. useAudioRecorder() + recorder.record() replace the deprecated
  // Audio.Recording class.
  //
  // FIX: Explainer modal uses animationType="none" so the modal view is fully
  // gone before we call requestRecordingPermissionsAsync (which must present
  // a native UIAlertController on iOS).

  async function handleVoiceMic() {
    if (Platform.OS === "web") return;
    if (recorderState.isRecording) {
      handleStopRecording(false);
      return;
    }
    if (!audioPermAsked) {
      setShowAudioExplainer(true);
      return;
    }
    // Already asked before — skip explainer
    const perm = await getRecordingPermissionsAsync();
    dlog("MIC_PERMISSION_RESULT (cached)", perm);
    if (perm.granted) {
      await startRecording();
    } else if (perm.canAskAgain) {
      await requestAndRecord();
    } else {
      Alert.alert(
        "Microphone access is off",
        "Enable microphone access in Settings to record and send voice messages.",
        [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]
      );
    }
  }

  /**
   * Called from the explainer modal's Continue button.
   * The modal uses animationType="none" so it is already gone by the time
   * this fires — no setTimeout needed before triggering the native dialog.
   */
  async function handleExplainerContinue() {
    dlog("MIC_MODAL_CONTINUE_PRESSED");
    setShowAudioExplainer(false);
    // Brief JS flush so the modal state update commits before the native dialog
    await new Promise<void>((r) => setTimeout(r, 0));
    await requestAndRecord();
  }

  async function requestAndRecord() {
    const perm = await requestRecordingPermissionsAsync();
    dlog("MIC_PERMISSION_RESULT", perm);
    await AsyncStorage.setItem(AUDIO_PERM_KEY, "true");
    if (isMountedRef.current) setAudioPermAsked(true);

    if (!perm.granted) {
      Alert.alert(
        "Microphone access is off",
        "Enable microphone access in Settings to record and send voice messages.",
        [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]
      );
      return;
    }
    await startRecording();
  }

  async function startRecording() {
    try {
      // Allow recording on iOS even in silent mode
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      dlog("RECORDING_STARTED");
    } catch (err) {
      console.error("RECORDING_START_FAILED", err);
      Alert.alert("Recording failed", "Torchy could not start the microphone. Please try again.");
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }).catch(() => {});
    }
  }

  function handleStopRecording(cancel: boolean) {
    if (!recorderState.isRecording && !recorderState.canRecord) return;
    const capturedDurationMs = recorderState.durationMillis;

    recorder.stop().then(async () => {
      dlog("RECORDING_STOPPED", { cancel, durationMs: capturedDurationMs });
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }).catch(() => {});

      if (cancel) return;

      const uri = recorder.uri;
      if (uri && capturedDurationMs > 500) {
        setPendingAudio({ uri, durationMs: capturedDurationMs });
      } else {
        Alert.alert("Too short", "Hold the microphone longer to record a voice message.");
      }
    }).catch((err) => {
      console.error("RECORDING_STOP_FAILED", err);
      Alert.alert("Recording error", "Something went wrong. Please try again.");
    });
  }

  async function doUploadAndSendAudio() {
    if (!pendingAudio || !accessToken || !messagesEndpoint) return;
    setIsUploadingAudio(true);
    setAudioUploadFailed(false);
    dlog("AUDIO_UPLOAD_STARTED", { uri: pendingAudio.uri });
    try {
      const api = buildApiClient(accessToken);
      const formData = new FormData();
      formData.append("file", { uri: pendingAudio.uri, type: "audio/m4a", name: "voice.m4a" } as any);
      const { url } = await api.uploadFile<{ url: string }>("/upload", formData);
      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "audio",
        audioUrl: url,
        audioDurationMs: Math.round(pendingAudio.durationMs),
      });
      dlog("AUDIO_MESSAGE_CREATED", { id: sent.id });
      setMessages((prev) => [...prev, sent]);
      setPendingAudio(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setAudioUploadFailed(true);
    } finally {
      setIsUploadingAudio(false);
    }
  }

  // ── Audio playback control (centralized) ──────────────────────────────────

  function handlePlayBubble(msg: ChatMessage) {
    if (!msg.audioUrl) return;
    const fullUrl = getFileUrl(msg.audioUrl);

    if (playingMsgId === msg.id) {
      // Toggle pause / resume for the currently-loaded message
      if (audioPlayerStatus.playing) {
        audioPlayer.pause();
      } else {
        audioPlayer.play();
      }
    } else {
      // Load a different message — replace the source and start playing
      audioPlayer.replace({ uri: fullUrl, headers: ownHeaders(fullUrl, accessToken) ?? {} });
      setPlayingMsgId(msg.id);
      audioPlayer.play();
    }
  }

  // ── Location ──────────────────────────────────────────────────────────────

  function withTimeout<T>(p: Promise<T>, ms: number, code: string): Promise<T> {
    return Promise.race([p, new Promise<T>((_, rej) => { const t = setTimeout(() => { clearTimeout(t); rej(new Error(code)); }, ms); })]);
  }

  async function tryReverseGeocode(coords: { latitude: number; longitude: number }): Promise<string | null> {
    try {
      const results = await withTimeout(Location.reverseGeocodeAsync(coords), 8000, "GEOCODE_TIMEOUT");
      const place = results[0];
      if (place) {
        const parts = [place.name, place.street, place.city, place.region].filter(Boolean);
        if (parts.length > 0) return parts.slice(0, 2).join(", ");
      }
    } catch (_) {}
    return null;
  }

  function getLocationViaWatch(ms: number): Promise<Location.LocationObject> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        locationSubRef.current?.remove();
        locationSubRef.current = null;
        reject(new Error("LOCATION_TIMEOUT"));
      }, ms);
      Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 0 },
        (pos) => { clearTimeout(timer); locationSubRef.current?.remove(); locationSubRef.current = null; resolve(pos); }
      ).then((sub) => { locationSubRef.current = sub; }).catch((err) => { clearTimeout(timer); reject(err); });
    });
  }

  async function handleChooseLocation() {
    setShowAttachSheet(false);
    cancelLocationRef.current = false;
    setLocationFetching(true);
    let coords: { latitude: number; longitude: number } | null = null;
    let isApproximate = false;
    try {
      const servicesEnabled = await withTimeout(Location.hasServicesEnabledAsync(), 5000, "SERVICES_TIMEOUT");
      if (!servicesEnabled) {
        if (isMountedRef.current && !cancelLocationRef.current)
          Alert.alert("Location services are off", "Turn on Location Services in your device settings.", [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]);
        return;
      }
      if (cancelLocationRef.current) return;
      let perm = await withTimeout(Location.getForegroundPermissionsAsync(), 5000, "PERM_CHECK_TIMEOUT");
      if (perm.status !== "granted") perm = await withTimeout(Location.requestForegroundPermissionsAsync(), 30000, "PERM_REQUEST_TIMEOUT");
      if (perm.status !== "granted") {
        if (isMountedRef.current && !cancelLocationRef.current)
          Alert.alert("Location permission needed", "Allow Torchy to access your location so you can share it.", [{ text: "Cancel", style: "cancel" }, { text: "Open Settings", onPress: () => Linking.openSettings() }]);
        return;
      }
      if (cancelLocationRef.current) return;
      let cached: { latitude: number; longitude: number } | null = null;
      try {
        const c = await withTimeout(Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 1500 }), 5000, "CACHED_TIMEOUT");
        if (c) cached = { latitude: c.coords.latitude, longitude: c.coords.longitude };
      } catch (_) {}
      if (cancelLocationRef.current) return;
      try {
        const fresh = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 15000, "LOC_TIMEOUT");
        if (!cancelLocationRef.current) coords = { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude };
      } catch {
        if (cancelLocationRef.current) return;
        if (cached) { coords = cached; isApproximate = true; }
        else {
          try {
            const w = await getLocationViaWatch(15000);
            if (!cancelLocationRef.current) coords = { latitude: w.coords.latitude, longitude: w.coords.longitude };
          } catch {
            if (cancelLocationRef.current) return;
            if (isMountedRef.current) Alert.alert("Couldn't get location", "GPS may be slow indoors. Try again or cancel.", [{ text: "Try Again", onPress: handleChooseLocation }, { text: "Cancel", style: "cancel" }]);
            return;
          }
        }
      }
      if (!coords || cancelLocationRef.current) return;
      let label = "Shared location";
      const geo = await tryReverseGeocode(coords);
      if (!cancelLocationRef.current) {
        if (geo) label = isApproximate ? `~${geo}` : geo;
        else if (isApproximate) label = "Recent location";
      }
      if (cancelLocationRef.current) return;
      if (isMountedRef.current) setPendingLocation({ latitude: coords.latitude, longitude: coords.longitude, label });
    } catch {
      if (isMountedRef.current && !cancelLocationRef.current)
        Alert.alert("Location error", "Something went wrong. Please try again.", [{ text: "Cancel", style: "cancel" }, { text: "Retry", onPress: handleChooseLocation }]);
    } finally {
      if (isMountedRef.current) setLocationFetching(false);
    }
  }

  async function doSendLocation() {
    if (!pendingLocation || !accessToken || !messagesEndpoint) return;
    try {
      const api = buildApiClient(accessToken);
      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "location",
        location: { latitude: pendingLocation.latitude, longitude: pendingLocation.longitude, label: pendingLocation.label },
      });
      setMessages((prev) => [...prev, sent]);
      setPendingLocation(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch { Alert.alert("Error", "Failed to send location. Please try again."); }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const title = otherPartyName ?? "Chat";
  const isRecordingActive = recorderState.isRecording;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.bottom}>
      <View style={[styles.container, { paddingTop: insets.top }]}>

        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={Colors.light.navy} />
          </Pressable>
          <View style={styles.headerCenter}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{title.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)}</Text>
            </View>
            <View>
              <Text style={styles.headerName}>{title}</Text>
              <Text style={styles.headerSub}>{jobId ? `Job #${jobId}` : offerId ? `Offer #${offerId}` : "Chat"}</Text>
            </View>
          </View>
          <View style={{ width: 36 }} />
        </View>

        {/* Message list */}
        {isLoading ? (
          <View style={styles.centred}><ActivityIndicator size="large" color={Colors.light.primary} /></View>
        ) : loadError ? (
          <View style={styles.emptyWrap}>
            <Feather name="wifi-off" size={40} color={Colors.light.mutedForeground} />
            <Text style={styles.emptyTitle}>Couldn't load messages</Text>
            <Text style={styles.emptyBody}>Check your connection and try again.</Text>
            <Pressable
              onPress={() => { if (accessToken) { setLoadError(false); setIsLoading(true); fetchMessages(accessToken).finally(() => setIsLoading(false)); } }}
              style={({ pressed }) => [styles.retryBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="refresh-cw" size={14} color="#fff" />
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Feather name="message-circle" size={40} color={Colors.light.mutedForeground} />
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptyBody}>Send the first message to get started.</Text>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => (
              <MessageBubble
                msg={item}
                isMine={item.senderId === user?.id?.toString()}
                accessToken={accessToken}
                onOpenImage={setViewingImageUrl}
                isAudioPlaying={playingMsgId === item.id && audioPlayerStatus.playing}
                audioProgressFraction={
                  playingMsgId === item.id && audioPlayerStatus.duration > 0
                    ? audioPlayerStatus.currentTime / audioPlayerStatus.duration
                    : 0
                }
                onPlayAudio={() => handlePlayBubble(item)}
              />
            )}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
          />
        )}

        {/* Composer */}
        {isRecordingActive ? (
          // ── Recording bar ──
          <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
            <View style={styles.recIndicator}>
              <View style={styles.recDot} />
              <Text style={styles.recTimer}>{fmtDuration(recorderState.durationMillis)}</Text>
            </View>
            <Pressable onPress={() => handleStopRecording(true)} style={styles.recCancelBtn} accessibilityRole="button" accessibilityLabel="Cancel recording">
              <Feather name="x" size={18} color={Colors.light.mutedForeground} />
              <Text style={styles.recCancelText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => handleStopRecording(false)} style={styles.recStopBtn} accessibilityRole="button" accessibilityLabel="Stop recording">
              <Feather name="stop-circle" size={18} color="#fff" />
              <Text style={styles.recStopText}>Stop</Text>
            </Pressable>
          </View>
        ) : (
          // ── Normal composer ──
          <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
            <Pressable onPress={() => setShowAttachSheet(true)} style={({ pressed }) => [styles.attachBtn, { opacity: pressed ? 0.7 : 1 }]}>
              {locationFetching ? <ActivityIndicator size="small" color={Colors.light.primary} /> : <Feather name="plus" size={20} color={Colors.light.primary} />}
            </Pressable>
            <TextInput
              style={styles.input}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Type a message…"
              placeholderTextColor={Colors.light.mutedForeground}
              multiline
              maxLength={4000}
              onSubmitEditing={sendMessage}
              returnKeyType="send"
              blurOnSubmit={false}
            />
            {inputText.trim() ? (
              <Pressable onPress={sendMessage} disabled={isSending} style={({ pressed }) => [styles.sendBtn, isSending && styles.sendBtnDisabled, { opacity: pressed ? 0.8 : 1 }]}>
                {isSending ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="send" size={18} color="#fff" />}
              </Pressable>
            ) : (
              <Pressable onPress={handleVoiceMic} style={({ pressed }) => [styles.sendBtn, { opacity: pressed ? 0.8 : 1 }]} accessibilityRole="button" accessibilityLabel="Record voice message">
                <Feather name="mic" size={18} color="#fff" />
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* ── Attachment sheet ─────────────────────────────────────────────────
           animationType="none" is CRITICAL: instant dismiss lets iOS fully
           release the modal's UIViewController before the picker presents. */}
      <Modal
        visible={showAttachSheet}
        transparent
        animationType="none"   // ← was "fade", caused picker to do nothing
        onRequestClose={() => setShowAttachSheet(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowAttachSheet(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Share</Text>
            <Pressable style={styles.sheetOption} onPress={handleTakePhoto}>
              <View style={[styles.sheetOptIcon, { backgroundColor: "#FF5A1F18" }]}>
                <Feather name="camera" size={20} color={Colors.light.primary} />
              </View>
              <Text style={styles.sheetOptText}>Take Photo</Text>
            </Pressable>
            <Pressable style={styles.sheetOption} onPress={handleChooseFromLibrary}>
              <View style={[styles.sheetOptIcon, { backgroundColor: "#246BFD18" }]}>
                <Feather name="image" size={20} color="#246BFD" />
              </View>
              <Text style={styles.sheetOptText}>Choose from Library</Text>
            </Pressable>
            <Pressable style={styles.sheetOption} onPress={handleChooseLocation}>
              <View style={[styles.sheetOptIcon, { backgroundColor: "#22C55E18" }]}>
                <Feather name="map-pin" size={20} color="#22C55E" />
              </View>
              <Text style={styles.sheetOptText}>Send Location</Text>
            </Pressable>
            <Pressable style={[styles.sheetOption, styles.sheetCancel]} onPress={() => setShowAttachSheet(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Getting location */}
      <Modal visible={locationFetching} transparent animationType="fade" onRequestClose={() => { cancelLocationRef.current = true; setLocationFetching(false); }}>
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.locFetchWrap}>
              <ActivityIndicator size="large" color={Colors.light.primary} />
              <Text style={styles.locFetchTitle}>Getting your location…</Text>
              <Text style={styles.locFetchBody}>This may take a moment indoors.</Text>
            </View>
            <Pressable style={[styles.pvBtn, styles.pvBtnCancel]} onPress={() => { cancelLocationRef.current = true; setLocationFetching(false); }}>
              <Text style={styles.pvBtnCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Image preview */}
      <Modal visible={pendingImage !== null} transparent animationType="slide" onRequestClose={() => { if (!isUploading) setPendingImage(null); }}>
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Send Photo?</Text>
            {pendingImage && <Image source={{ uri: pendingImage.uri }} style={styles.pvImage} contentFit="contain" />}
            {uploadFailed && <Text style={styles.errText}>Upload failed. Please try again.</Text>}
            {isUploading ? (
              <View style={styles.pvActions}><ActivityIndicator size="small" color={Colors.light.primary} /><Text style={styles.uploadingText}>Uploading…</Text></View>
            ) : (
              <View style={styles.pvActions}>
                <Pressable style={[styles.pvBtn, styles.pvBtnCancel]} onPress={() => { setPendingImage(null); setUploadFailed(false); }}>
                  <Text style={styles.pvBtnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.pvBtn, styles.pvBtnSend]} onPress={doUploadAndSend}>
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.pvBtnSendText}>{uploadFailed ? "Retry" : "Send"}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Audio preview */}
      <Modal visible={pendingAudio !== null} transparent animationType="slide" onRequestClose={() => { if (!isUploadingAudio) setPendingAudio(null); }}>
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Send Voice Message?</Text>
            <View style={styles.audioPendCard}>
              <View style={styles.audioPendIcon}><Feather name="mic" size={32} color={Colors.light.primary} /></View>
              <Text style={styles.audioPendDur}>{pendingAudio ? fmtDuration(pendingAudio.durationMs) : "0:00"}</Text>
            </View>
            {audioUploadFailed && <Text style={styles.errText}>Upload failed. Please try again.</Text>}
            {isUploadingAudio ? (
              <View style={styles.pvActions}><ActivityIndicator size="small" color={Colors.light.primary} /><Text style={styles.uploadingText}>Uploading…</Text></View>
            ) : (
              <View style={styles.pvActions}>
                <Pressable style={[styles.pvBtn, styles.pvBtnCancel]} onPress={() => { setPendingAudio(null); setAudioUploadFailed(false); }}>
                  <Text style={styles.pvBtnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.pvBtn, styles.pvBtnSend]} onPress={doUploadAndSendAudio}>
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.pvBtnSendText}>{audioUploadFailed ? "Retry" : "Send"}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Location confirm */}
      <Modal visible={pendingLocation !== null} transparent animationType="slide" onRequestClose={() => setPendingLocation(null)}>
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Share Location?</Text>
            <View style={styles.locConfCard}>
              <View style={styles.locConfIcon}><Feather name="map-pin" size={28} color={Colors.light.primary} /></View>
              <Text style={styles.locConfLabel}>{pendingLocation?.label}</Text>
              <Text style={styles.locConfBody}>You are about to share your current location with <Text style={{ fontFamily: "Inter_600SemiBold" }}>{title}</Text>.</Text>
              <Pressable onPress={() => pendingLocation && openMaps(pendingLocation.latitude.toString(), pendingLocation.longitude.toString(), pendingLocation.label)} style={styles.mapsPreviewBtn}>
                <Text style={styles.mapsPreviewText}>Preview in Maps</Text>
              </Pressable>
            </View>
            <View style={styles.pvActions}>
              <Pressable style={[styles.pvBtn, styles.pvBtnCancel]} onPress={() => setPendingLocation(null)}><Text style={styles.pvBtnCancelText}>Cancel</Text></Pressable>
              <Pressable style={[styles.pvBtn, styles.pvBtnSend]} onPress={doSendLocation}><Feather name="map-pin" size={16} color="#fff" /><Text style={styles.pvBtnSendText}>Send</Text></Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Microphone explainer (HIG-compliant pre-permission screen)
           animationType="none" is CRITICAL: the native permission UIAlertController
           cannot present while a React Native Modal is in an animated transition.
           With "none", the modal is fully gone before we call
           requestRecordingPermissionsAsync(). */}
      <Modal
        visible={showAudioExplainer}
        transparent
        animationType="none"   // ← was "fade", caused Continue to appear broken
        onRequestClose={() => setShowAudioExplainer(false)}
      >
        <Pressable style={styles.explainerOverlay} onPress={() => setShowAudioExplainer(false)}>
          <Pressable style={styles.explainerCard} onPress={() => {}}>
            <View style={styles.explainerIconWrap}>
              <Feather name="mic" size={32} color={Colors.light.primary} />
            </View>
            <Text style={styles.explainerTitle}>Send a voice message</Text>
            <Text style={styles.explainerBody}>
              Torchy uses your microphone to record a voice message that you choose to send in this conversation.
            </Text>
            <Pressable
              style={({ pressed }) => [styles.explainerBtn, { opacity: pressed ? 0.85 : 1 }]}
              onPress={handleExplainerContinue}
            >
              <Text style={styles.explainerBtnText}>Continue</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full-screen image viewer */}
      <Modal visible={viewingImageUrl !== null} transparent animationType="fade" onRequestClose={() => setViewingImageUrl(null)}>
        <View style={styles.fsViewer}>
          <Pressable style={styles.fsClose} onPress={() => setViewingImageUrl(null)}>
            <Feather name="x" size={24} color="#fff" />
          </Pressable>
          {viewingImageUrl && (
            <Image source={{ uri: viewingImageUrl, headers: ownHeaders(viewingImageUrl, accessToken) }} style={styles.fsImage} contentFit="contain" />
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const C = Colors.light;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },

  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.background },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.border },
  headerCenter: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.primary + "20", alignItems: "center", justifyContent: "center" },
  avatarText: { fontSize: 14, fontFamily: "Inter_700Bold", color: C.primary },
  headerName: { fontSize: 15, fontFamily: "Inter_700Bold", color: C.navy },
  headerSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.mutedForeground },

  centred: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  emptyBody: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center" },
  retryBtn: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.primary, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11, marginTop: 4 },
  retryBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },

  messageList: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },

  bubbleWrap: { marginBottom: 10, maxWidth: "80%" },
  bwMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  bwTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleMine: { backgroundColor: C.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  bubbleTextMine: { color: "#fff" },
  bubbleTextTheirs: { color: C.navy },
  bubbleTime: { fontSize: 10, fontFamily: "Inter_400Regular", color: C.mutedForeground, marginTop: 3 },

  imgWrap: { borderRadius: 14, overflow: "hidden", position: "relative" },
  imgThumb: { width: 200, height: 150, borderRadius: 14 },
  imgIcon: { position: "absolute", bottom: 8, right: 8, backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 6, padding: 4 },

  locCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 12, minWidth: 180, maxWidth: 240 },
  locCardMine: { backgroundColor: C.primary, borderColor: C.primary },
  locIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: C.primary + "18", alignItems: "center", justifyContent: "center" },
  locLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.navy },
  locLabelMine: { color: "#fff" },
  openMaps: { fontSize: 11, fontFamily: "Inter_500Medium", color: C.primary },
  openMapsMine: { color: "rgba(255,255,255,0.8)" },

  // Audio bubble
  audioBubble: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 18, minWidth: 190, maxWidth: 240 },
  abMine: { backgroundColor: C.primary, borderBottomRightRadius: 4 },
  abTheirs: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  audioPlayBtn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  apbMine: { backgroundColor: "rgba(255,255,255,0.9)" },
  apbTheirs: { backgroundColor: C.primary },
  audioInfo: { flex: 1, gap: 5 },
  audioTrack: { height: 3, borderRadius: 2, overflow: "hidden" },
  atMine: { backgroundColor: "rgba(255,255,255,0.3)" },
  atTheirs: { backgroundColor: C.border },
  audioFill: { height: 3, borderRadius: 2 },
  audioDuration: { fontSize: 11, fontFamily: "Inter_500Medium" },
  adMine: { color: "rgba(255,255,255,0.75)" },
  adTheirs: { color: C.mutedForeground },

  // Composer
  inputBar: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.background },
  attachBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.card, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.primary + "44" },
  input: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 21, paddingHorizontal: 16, paddingVertical: 10, fontSize: 14, fontFamily: "Inter_400Regular", color: C.navy },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", shadowColor: C.primary, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  sendBtnDisabled: { backgroundColor: C.mutedForeground, shadowOpacity: 0, elevation: 0 },

  // Recording bar
  recIndicator: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#EF4444" },
  recTimer: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: C.navy },
  recCancelBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 10 },
  recCancelText: { fontSize: 14, fontFamily: "Inter_500Medium", color: C.mutedForeground },
  recStopBtn: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.primary, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, height: 42 },
  recStopText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Attachment sheet
  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12, paddingHorizontal: 20, gap: 4 },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: C.border, alignSelf: "center", marginBottom: 8 },
  sheetTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.mutedForeground, marginBottom: 4 },
  sheetOption: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border },
  sheetOptIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  sheetOptText: { fontSize: 16, fontFamily: "Inter_500Medium", color: C.navy },
  sheetCancel: { borderBottomWidth: 0, justifyContent: "center", marginTop: 4 },
  sheetCancelText: { fontSize: 16, fontFamily: "Inter_500Medium", color: C.mutedForeground, textAlign: "center", flex: 1 },

  // Preview sheets
  pvOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  pvSheet: { backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 20, paddingHorizontal: 20, gap: 16 },
  pvTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  pvImage: { width: "100%", height: 280, borderRadius: 16, backgroundColor: C.card },
  errText: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#EF4444", textAlign: "center" },
  uploadingText: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.mutedForeground },
  pvActions: { flexDirection: "row", gap: 12, alignItems: "center", justifyContent: "center" },
  pvBtn: { flex: 1, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8 },
  pvBtnCancel: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  pvBtnCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.navy },
  pvBtnSend: { backgroundColor: C.primary },
  pvBtnSendText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Audio pending preview
  audioPendCard: { alignItems: "center", gap: 12, paddingVertical: 16 },
  audioPendIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.primary + "15", alignItems: "center", justifyContent: "center" },
  audioPendDur: { fontSize: 28, fontFamily: "Inter_700Bold", color: C.navy },

  // Location modals
  locFetchWrap: { alignItems: "center", gap: 12, paddingVertical: 20 },
  locFetchTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  locFetchBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center" },
  locConfCard: { alignItems: "center", gap: 10, paddingVertical: 8 },
  locConfIcon: { width: 60, height: 60, borderRadius: 16, backgroundColor: C.primary + "18", alignItems: "center", justifyContent: "center" },
  locConfLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.navy, textAlign: "center" },
  locConfBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center", lineHeight: 20 },
  mapsPreviewBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  mapsPreviewText: { fontSize: 13, fontFamily: "Inter_500Medium", color: C.primary },

  // Mic explainer modal
  explainerOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  explainerCard: { backgroundColor: C.background, borderRadius: 20, padding: 28, alignItems: "center", gap: 14, width: "100%", maxWidth: 360 },
  explainerIconWrap: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.primary + "15", alignItems: "center", justifyContent: "center" },
  explainerTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  explainerBody: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center", lineHeight: 22 },
  explainerBtn: { width: "100%", height: 52, borderRadius: 14, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", marginTop: 4 },
  explainerBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Full-screen image viewer
  fsViewer: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  fsClose: { position: "absolute", top: 52, right: 20, zIndex: 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  fsImage: { width: "100%", height: "100%" },
});
