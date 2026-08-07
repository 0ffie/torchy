/**
 * chat.tsx — Torchy chat screen
 *
 * Bug fixes in this version (per spec):
 *
 * 1. Take Photo / Choose from Library did nothing:
 *    - Used a ref guard that could get stuck
 *    - Launched picker while the attachment sheet was still visually animating
 *    Fix: nativePickerOpening state + closeSheetBeforeNativeAction() which awaits
 *    InteractionManager.runAfterInteractions + 150 ms before touching any native API.
 *
 * 2. Voice-message playback was silent:
 *    - Audio mode was never configured for playback on iPhone (silent switch / routing)
 *    - Playback errors were swallowed silently
 *    Fix: setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }) before
 *    every play() call; URL validated as remote HTTPS; errors logged and surfaced.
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
import * as FileSystem from "expo-file-system/legacy";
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

// ─── Constants ────────────────────────────────────────────────────────────────

const AUDIO_PERM_KEY = "torchy_chat_audio_perm_asked";
const MAX_REC_MS = 120_000; // 2 minutes

// ─── Types ────────────────────────────────────────────────────────────────────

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

/**
 * Tracks the single currently-active voice-message player.
 * positionMs / durationMs are derived from the expo-audio player status.
 */
type ActiveAudioState = {
  messageId: string | null;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
};

// ─── Dev-only log ─────────────────────────────────────────────────────────────

function dlog(label: string, ...args: unknown[]) {
  if (__DEV__) console.log(`[CHAT] ${label}`, ...args);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function fmtDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

function getFileUrl(path: string): string {
  return path.startsWith("http") ? path : `${BASE_URL}${path}`;
}

/** Returns true if the URL is a persistent remote URL safe to store and play. */
function isRemoteUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return url.startsWith("https://") || url.startsWith("http://");
}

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
  Linking.canOpenURL(url).then((ok) =>
    Linking.openURL(ok ? url : `https://maps.google.com/?q=${lat},${lng}`)
  );
}

// ─── Audio Bubble ─────────────────────────────────────────────────────────────

function AudioBubble({
  msg,
  isMine,
  active,
  onPress,
  onLongPress,
}: {
  msg: ChatMessage;
  isMine: boolean;
  active: ActiveAudioState;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const isThisMsg = active.messageId === msg.id;
  const isPlaying = isThisMsg && active.isPlaying;
  const durationMs = isThisMsg && active.durationMs > 0 ? active.durationMs : (msg.audioDurationMs ?? 0);
  const posMs = isThisMsg ? active.positionMs : 0;
  const progressFraction = durationMs > 0 ? Math.min(1, posMs / durationMs) : 0;
  const timeLabel = isThisMsg && posMs > 0 ? fmtDuration(posMs) : fmtDuration(durationMs);

  return (
    <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
      <Pressable
        onPress={onPress}
        onLongPress={!isMine && onLongPress ? onLongPress : undefined}
        delayLongPress={400}
        style={[styles.audioBubble, isMine ? styles.abMine : styles.abTheirs]}
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? "Pause voice message" : "Play voice message"}
      >
        <View style={[styles.audioPlayBtn, isMine ? styles.apbMine : styles.apbTheirs]}>
          <Feather
            name={isPlaying ? "pause" : "play"}
            size={16}
            color={isMine ? Colors.light.primary : "#fff"}
          />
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
          <Text style={[styles.audioDuration, isMine ? styles.adMine : styles.adTheirs]}>
            {timeLabel}
          </Text>
        </View>
        <Feather
          name="mic"
          size={13}
          color={isMine ? "rgba(255,255,255,0.55)" : Colors.light.mutedForeground}
          style={{ marginLeft: 4 }}
        />
      </Pressable>
      <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
        {formatTime(msg.createdAt)}
        {isMine && msg.readAt ? (
          <Text style={{ color: Colors.light.primary }}> ✓</Text>
        ) : null}
      </Text>
    </View>
  );
}

// ─── Message Bubble ───────────────────────────────────────────────────────────

function MessageBubble({
  msg,
  isMine,
  accessToken,
  onOpenImage,
  activeAudio,
  onPlayAudio,
  onLongPress,
}: {
  msg: ChatMessage;
  isMine: boolean;
  accessToken: string | null;
  onOpenImage: (url: string) => void;
  activeAudio: ActiveAudioState;
  onPlayAudio: (msg: ChatMessage) => void;
  onLongPress?: (msg: ChatMessage) => void;
}) {
  if (msg.type === "audio") {
    return (
      <AudioBubble
        msg={msg}
        isMine={isMine}
        active={activeAudio}
        onPress={() => onPlayAudio(msg)}
        onLongPress={!isMine && onLongPress ? () => onLongPress(msg) : undefined}
      />
    );
  }

  if (msg.type === "image" && msg.imageUrl) {
    const fullUrl = getFileUrl(msg.imageUrl);
    return (
      <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
        <Pressable
          onPress={() => onOpenImage(fullUrl)}
          onLongPress={!isMine && onLongPress ? () => onLongPress(msg) : undefined}
          delayLongPress={400}
          style={({ pressed }) => [styles.imgWrap, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Image
            source={{ uri: fullUrl, headers: ownHeaders(fullUrl, accessToken) }}
            style={styles.imgThumb}
            contentFit="cover"
            transition={200}
          />
          <View style={styles.imgIcon}>
            <Feather name="maximize-2" size={14} color="#fff" />
          </View>
        </Pressable>
        <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
          {formatTime(msg.createdAt)}
          {isMine && msg.readAt ? (
            <Text style={{ color: Colors.light.primary }}> ✓</Text>
          ) : null}
        </Text>
      </View>
    );
  }

  if (msg.type === "location" && msg.locationLat && msg.locationLng) {
    return (
      <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
        <Pressable
          onPress={() => openMaps(msg.locationLat!, msg.locationLng!, msg.locationLabel ?? "")}
          onLongPress={!isMine && onLongPress ? () => onLongPress(msg) : undefined}
          delayLongPress={400}
          style={({ pressed }) => [
            styles.locCard,
            isMine && styles.locCardMine,
            { opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <View style={styles.locIcon}>
            <Feather
              name="map-pin"
              size={20}
              color={isMine ? "#fff" : Colors.light.primary}
            />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              style={[styles.locLabel, isMine && styles.locLabelMine]}
              numberOfLines={2}
            >
              {msg.locationLabel ||
                `${parseFloat(msg.locationLat).toFixed(4)}, ${parseFloat(msg.locationLng).toFixed(4)}`}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Text style={[styles.openMaps, isMine && styles.openMapsMine]}>
                Open in Maps
              </Text>
              <Feather
                name="arrow-up-right"
                size={12}
                color={isMine ? "rgba(255,255,255,0.8)" : Colors.light.primary}
              />
            </View>
          </View>
        </Pressable>
        <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
          {formatTime(msg.createdAt)}
          {isMine && msg.readAt ? (
            <Text style={{ color: Colors.light.primary }}> ✓</Text>
          ) : null}
        </Text>
      </View>
    );
  }

  // text
  return (
    <View style={[styles.bubbleWrap, isMine ? styles.bwMine : styles.bwTheirs]}>
      <Pressable
        onLongPress={!isMine && onLongPress ? () => onLongPress(msg) : undefined}
        delayLongPress={400}
      >
        <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
          <Text
            style={[
              styles.bubbleText,
              isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs,
            ]}
          >
            {msg.body ?? ""}
          </Text>
        </View>
      </Pressable>
      <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
        {formatTime(msg.createdAt)}
        {isMine && msg.readAt ? (
          <Text style={{ color: Colors.light.primary }}> ✓</Text>
        ) : null}
      </Text>
    </View>
  );
}

// ─── Chat Screen ──────────────────────────────────────────────────────────────

export default function ChatScreen() {
  const { conversationId, jobId, offerId, otherPartyName, otherPartyUserId } =
    useLocalSearchParams<{
      conversationId?: string;
      jobId?: string;
      offerId?: string;
      otherPartyName?: string;
      /** The other party's user ID — used for report/block API calls. */
      otherPartyUserId?: string;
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
  const isMountedRef = useRef(true);

  // ── Message list ───────────────────────────────────────────────────────────
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  // ── Attachment sheet ───────────────────────────────────────────────────────
  const [showAttachSheet, setShowAttachSheet] = useState(false);

  /**
   * nativePickerOpening is STATE (not a ref) so that the UI can reflect
   * the "busy" period while the attachment sheet animates out and the
   * native camera/picker is launching. This prevents double-taps.
   */
  const [nativePickerOpening, setNativePickerOpening] = useState(false);

  // Image preview before sending
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);

  // ── Location ───────────────────────────────────────────────────────────────
  const [pendingLocation, setPendingLocation] = useState<PendingLocation | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);
  const cancelLocationRef = useRef(false);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);

  // ── Voice recording (expo-audio) ───────────────────────────────────────────
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [showAudioExplainer, setShowAudioExplainer] = useState(false);
  const [pendingAudio, setPendingAudio] = useState<PendingAudio | null>(null);
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [audioUploadFailed, setAudioUploadFailed] = useState(false);
  const [audioPermAsked, setAudioPermAsked] = useState(false);

  // ── Voice message playback (expo-audio, centralized) ──────────────────────
  //
  // A single AudioPlayer lives for the lifetime of this screen so that only
  // one voice message plays at a time and the player object is never recreated
  // inside a list render.  useAudioPlayer() with no initial source creates an
  // idle player; we load a source later with player.replace().
  const audioPlayer = useAudioPlayer();
  const audioPlayerStatus = useAudioPlayerStatus(audioPlayer);

  const [activeAudio, setActiveAudio] = useState<ActiveAudioState>({
    messageId: null,
    isPlaying: false,
    positionMs: 0,
    durationMs: 0,
  });

  // ── Image viewer ───────────────────────────────────────────────────────────
  const [viewingImageUrl, setViewingImageUrl] = useState<string | null>(null);

  // ── Report / Block ─────────────────────────────────────────────────────────
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [reportingMessage, setReportingMessage] = useState<ChatMessage | null>(null);
  const [reportingUser, setReportingUser] = useState(false); // "Report User" from ⋮ menu
  const [reportReason, setReportReason] = useState<string | null>(null);
  const [reportDetails, setReportDetails] = useState("");
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isBlocking, setIsBlocking] = useState(false);
  const [blockedThisUser, setBlockedThisUser] = useState(false);
  // Derived from loaded messages so the ⋮ menu works even when otherPartyUserId
  // isn't passed as a URL param (most navigation callsites don't pass it).
  const [derivedOtherPartyUserId, setDerivedOtherPartyUserId] = useState<string | null>(null);

  // ─── Lifecycle ─────────────────────────────────────────────────────────────

  useEffect(() => {
    isMountedRef.current = true;
    AsyncStorage.getItem(AUDIO_PERM_KEY).then((v) => {
      if (v === "true" && isMountedRef.current) setAudioPermAsked(true);
    });
    return () => {
      isMountedRef.current = false;
      locationSubRef.current?.remove();
      if (recorderState.isRecording) recorder.stop().catch(() => {});
      try { audioPlayer.pause(); } catch (_) {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derive the other party's user ID from any message not sent by the current user.
  // This makes the ⋮ menu appear even when callsites don't pass otherPartyUserId.
  useEffect(() => {
    if (derivedOtherPartyUserId || !user?.id) return;
    const other = messages.find((m) => m.senderId !== String(user.id));
    if (other) {
      setDerivedOtherPartyUserId(other.senderId);
      dlog("OTHER_PARTY_RESOLVED", other.senderId);
    }
  }, [messages, user?.id, derivedOtherPartyUserId]);

  // Auto-stop recording at the 2-minute limit
  useEffect(() => {
    if (recorderState.isRecording && recorderState.durationMillis >= MAX_REC_MS) {
      handleStopRecording(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorderState.durationMillis]);

  // Mirror expo-audio player status → ActiveAudioState
  useEffect(() => {
    if (!activeAudio.messageId) return;
    const positionMs = Math.round(audioPlayerStatus.currentTime * 1000);
    const durationMs = Math.round(audioPlayerStatus.duration * 1000);
    const isPlaying = audioPlayerStatus.playing;

    setActiveAudio((prev) => ({
      ...prev,
      isPlaying,
      positionMs,
      durationMs: durationMs > 0 ? durationMs : prev.durationMs,
    }));

    dlog("AUDIO_PLAYER_STATUS", {
      messageId: activeAudio.messageId,
      positionMs,
      durationMs,
      isPlaying,
      isLoaded: audioPlayerStatus.isLoaded,
      isBuffering: audioPlayerStatus.isBuffering,
    });

    // Detect natural end-of-track: not playing, loaded, position ≥ duration
    if (
      audioPlayerStatus.isLoaded &&
      !isPlaying &&
      durationMs > 0 &&
      positionMs >= durationMs - 150
    ) {
      setActiveAudio((prev) => ({
        ...prev,
        isPlaying: false,
        positionMs: 0,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioPlayerStatus]);

  // ─── Message polling ────────────────────────────────────────────────────────

  const fetchMessages = useCallback(
    async (token: string) => {
      if (!messagesEndpoint) return;
      const api = buildApiClient(token);
      try {
        const data = await api.get<ChatMessage[]>(messagesEndpoint);
        if (isMountedRef.current) setMessages(data);
      } catch (_) {}
    },
    [messagesEndpoint]
  );

  useEffect(() => {
    if (!messagesEndpoint) { setIsLoading(false); return; }
    if (!accessToken) return;

    setIsLoading(true);
    setLoadError(false);
    const timer = setTimeout(() => { if (isMountedRef.current) { setIsLoading(false); setLoadError(true); } }, 12000);

    fetchMessages(accessToken).finally(() => {
      clearTimeout(timer);
      if (isMountedRef.current) setIsLoading(false);
    });

    const interval = setInterval(() => {
      if (accessTokenRef.current) fetchMessages(accessTokenRef.current);
    }, 5000);

    return () => { clearInterval(interval); clearTimeout(timer); };
  }, [accessToken, messagesEndpoint, fetchMessages]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 80);
    }
  }, [messages.length]);

  // ─── Text message ───────────────────────────────────────────────────────────

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (!text || !accessToken || !messagesEndpoint || isSending) return;
    setIsSending(true);
    setInputText("");
    const api = buildApiClient(accessToken);
    try {
      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "text",
        body: text,
      });
      setMessages((prev) => [...prev, sent]);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (_) {
      setInputText(text);
    } finally {
      setIsSending(false);
    }
  }, [inputText, accessToken, messagesEndpoint, isSending]);

  // ─── Attachment sheet helpers ────────────────────────────────────────────────

  /**
   * Close the attachment sheet, then wait for all JS interactions to flush
   * plus an additional 150 ms so iOS has fully released the modal's native
   * UIViewController before we try to present the camera or photo picker.
   *
   * Matching the exact pattern specified:
   *   setAttachmentSheetVisible(false)
   *   InteractionManager.runAfterInteractions(() => { setTimeout(resolve, 150) })
   */
  async function closeSheetBeforeNativeAction() {
    setShowAttachSheet(false);
    await new Promise<void>((resolve) => {
      InteractionManager.runAfterInteractions(() => {
        setTimeout(resolve, 150);
      });
    });
  }

  // ─── Take Photo ─────────────────────────────────────────────────────────────

  async function handleTakePhoto() {
    if (nativePickerOpening) return;

    try {
      setNativePickerOpening(true);
      console.log("ATTACHMENT_CAMERA_PRESSED");

      await closeSheetBeforeNativeAction();
      console.log("ATTACHMENT_SHEET_DISMISSED");

      let permission = await ImagePicker.getCameraPermissionsAsync();

      if (permission.status !== "granted" && permission.canAskAgain) {
        permission = await ImagePicker.requestCameraPermissionsAsync();
      }

      console.log(
        "CAMERA_PERMISSION_RESULT",
        permission.status,
        permission.canAskAgain
      );

      if (permission.status !== "granted") {
        if (!permission.canAskAgain) {
          Alert.alert(
            "Camera access is off",
            "Enable camera access in Settings to take and send photos.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        }
        return;
      }

      console.log("CAMERA_PICKER_OPENING");

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.8,
      });

      console.log(
        "CAMERA_PICKER_RESULT",
        result.canceled,
        result.assets?.length
      );

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri) throw new Error("CAMERA_NO_ASSET_URI");

      setPendingImage({
        uri: asset.uri,
        mimeType: asset.mimeType ?? "image/jpeg",
        fileName: asset.fileName ?? "photo.jpg",
      });
    } catch (error) {
      console.error("CAMERA_FLOW_FAILED", error);
      Alert.alert(
        "Camera unavailable",
        "Torchy could not open the camera. Please try again."
      );
    } finally {
      setNativePickerOpening(false);
    }
  }

  // ─── Choose from Library ─────────────────────────────────────────────────────

  async function handleChooseFromLibrary() {
    if (nativePickerOpening) return;

    try {
      setNativePickerOpening(true);
      console.log("ATTACHMENT_LIBRARY_PRESSED");

      await closeSheetBeforeNativeAction();
      console.log("ATTACHMENT_SHEET_DISMISSED");

      let permission = await ImagePicker.getMediaLibraryPermissionsAsync();

      if (permission.status !== "granted" && permission.canAskAgain) {
        permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      }

      console.log(
        "LIBRARY_PERMISSION_RESULT",
        permission.status,
        permission.canAskAgain,
        (permission as any).accessPrivileges ?? "n/a"
      );

      if (permission.status !== "granted") {
        if (!permission.canAskAgain) {
          Alert.alert(
            "Photo access is off",
            "Enable photo access in Settings to choose and send photos.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        }
        return;
      }

      console.log("LIBRARY_PICKER_OPENING");

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        quality: 0.8,
      });

      console.log(
        "LIBRARY_PICKER_RESULT",
        result.canceled,
        result.assets?.length
      );

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri) throw new Error("LIBRARY_NO_ASSET_URI");

      setPendingImage({
        uri: asset.uri,
        mimeType: asset.mimeType ?? "image/jpeg",
        fileName: asset.fileName ?? "photo.jpg",
      });
    } catch (error) {
      console.error("LIBRARY_FLOW_FAILED", error);
      Alert.alert(
        "Photos unavailable",
        "Torchy could not open your photo library. Please try again."
      );
    } finally {
      setNativePickerOpening(false);
    }
  }

  // ─── Image upload and send ───────────────────────────────────────────────────

  async function uploadAndSendImage() {
    if (!pendingImage || !accessToken || !messagesEndpoint) return;
    setIsUploading(true);
    setUploadFailed(false);
    try {
      const api = buildApiClient(accessToken);
      const formData = new FormData();
      formData.append("file", {
        uri: pendingImage.uri,
        type: pendingImage.mimeType,
        name: pendingImage.fileName,
      } as any);
      const { url } = await api.uploadFile<{ url: string }>("/upload", formData);
      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "image",
        imageUrl: url,
      });
      setMessages((prev) => [...prev, sent]);
      setPendingImage(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      setUploadFailed(true);
    } finally {
      setIsUploading(false);
    }
  }

  // ─── Voice recording ─────────────────────────────────────────────────────────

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
    const perm = await getRecordingPermissionsAsync();
    if (perm.granted) {
      await startRecording();
    } else if (perm.canAskAgain) {
      await requestAndRecord();
    } else {
      Alert.alert(
        "Microphone access is off",
        "Enable microphone access in Settings to record voice messages.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
    }
  }

  async function handleExplainerContinue() {
    setShowAudioExplainer(false);
    await new Promise<void>((r) => setTimeout(r, 0));
    await requestAndRecord();
  }

  async function requestAndRecord() {
    const perm = await requestRecordingPermissionsAsync();
    await AsyncStorage.setItem(AUDIO_PERM_KEY, "true");
    if (isMountedRef.current) setAudioPermAsked(true);
    if (!perm.granted) {
      Alert.alert(
        "Microphone access is off",
        "Enable microphone access in Settings to record voice messages.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    await startRecording();
  }

  async function startRecording() {
    try {
      // Switch to recording mode so iOS routes audio correctly
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch (err) {
      console.error("RECORDING_START_FAILED", err);
      Alert.alert("Recording failed", "Could not start the microphone. Please try again.");
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false }).catch(() => {});
    }
  }

  function handleStopRecording(cancel: boolean) {
    const capturedMs = recorderState.durationMillis;
    recorder
      .stop()
      .then(async () => {
        // Restore playback mode immediately after recording
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        }).catch(() => {});
        if (cancel) return;
        const uri = recorder.uri;
        if (uri && capturedMs > 500) {
          setPendingAudio({ uri, durationMs: capturedMs });
        } else {
          Alert.alert("Too short", "Hold the microphone longer to record a message.");
        }
      })
      .catch((err) => {
        console.error("RECORDING_STOP_FAILED", err);
        Alert.alert("Recording error", "Something went wrong. Please try again.");
      });
  }

  async function uploadAndSendAudio() {
    if (!pendingAudio || !accessToken || !messagesEndpoint) return;
    setIsUploadingAudio(true);
    setAudioUploadFailed(false);

    const { uri, durationMs } = pendingAudio;

    try {
      // ── Step 1: validate the local recording file ──────────────────────────
      console.log("VOICE_RECORDING_URI", uri);

      if (!uri) throw new Error("VOICE_URI_NULL");

      // Use expo-file-system/legacy for getInfoAsync — the root expo-file-system
      // import throws a deprecation error at runtime in SDK 54 when getInfoAsync
      // is called; the /legacy sub-path preserves the same API without throwing.
      const fileInfo = await FileSystem.getInfoAsync(uri);
      console.log("VOICE_FILE_EXISTS", fileInfo.exists);
      console.log("VOICE_FILE_SIZE", fileInfo.exists ? (fileInfo as any).size ?? 0 : 0);

      if (!fileInfo.exists) {
        Alert.alert(
          "Recording unavailable",
          "Recording could not be prepared. Please record again."
        );
        setPendingAudio(null);
        return;
      }

      const fileSize: number = fileInfo.exists ? (fileInfo as any).size ?? 0 : 0;
      if (fileSize <= 0) {
        Alert.alert(
          "Recording empty",
          "Recording could not be prepared. Please record again."
        );
        setPendingAudio(null);
        return;
      }

      if (durationMs <= 0) throw new Error("VOICE_DURATION_ZERO");

      // ── Step 2: determine MIME type & extension ────────────────────────────
      // expo-audio RecordingPresets.HIGH_QUALITY produces .m4a (MPEG-4 AAC).
      // The correct MIME type for .m4a is audio/mp4 — not audio/m4a.
      // multer's file filter checks file.mimetype.startsWith("audio/") so
      // audio/mp4 passes cleanly.
      const mimeType = "audio/mp4";
      const fileName = "voice.m4a";
      console.log("VOICE_FILE_MIME", mimeType);

      // ── Step 3: upload ─────────────────────────────────────────────────────
      // The server (Express + multer + local disk) returns a server-relative
      // path like /api/files/{uuid}.m4a — NOT an http:// URL.  Do NOT reject
      // this path; it is the correct permanent storage location for this backend.
      const uploadPath = "/upload";
      console.log("VOICE_UPLOAD_PATH", uploadPath);
      console.log("VOICE_UPLOAD_STARTED", { uri, mimeType, fileName, durationMs });

      const api = buildApiClient(accessToken);
      const formData = new FormData();
      formData.append("file", {
        uri,
        type: mimeType,
        name: fileName,
      } as any);

      let uploadedUrl: string;
      try {
        const response = await api.uploadFile<{ url: string }>(uploadPath, formData);
        uploadedUrl = response.url;
        console.log("VOICE_UPLOAD_RESPONSE", uploadedUrl);
      } catch (uploadErr: any) {
        // Log the full error details for diagnosis
        console.error("VOICE_UPLOAD_ERROR", {
          name: uploadErr?.name,
          message: uploadErr?.message,
          status: uploadErr?.status,
          body: uploadErr?.body,
          uri,
          fileSize,
          mimeType,
        });
        throw uploadErr;
      }

      // uploadedUrl is a server-relative path (/api/files/…) — this is
      // valid permanent storage for this backend.  Do not apply isRemoteUrl()
      // here; that check is only for local file:// / content:// URIs.
      if (!uploadedUrl || uploadedUrl.startsWith("file://") || uploadedUrl.startsWith("content://")) {
        throw new Error(`VOICE_INVALID_STORED_URL: ${uploadedUrl}`);
      }

      console.log("VOICE_REMOTE_URL", uploadedUrl);

      // ── Step 4: insert message ─────────────────────────────────────────────
      console.log("VOICE_MESSAGE_INSERT_STARTED", {
        endpoint: messagesEndpoint,
        audioUrl: uploadedUrl,
        audioDurationMs: Math.round(durationMs),
      });

      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "audio",
        audioUrl: uploadedUrl,
        audioDurationMs: Math.round(durationMs),
      });

      console.log("VOICE_MESSAGE_INSERT_RESULT", { id: sent.id, type: sent.type });

      // ── Step 5: update UI — only clear draft after both steps succeed ──────
      setMessages((prev) => [...prev, sent]);
      setPendingAudio(null);   // clear only on full success
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (err: any) {
      // Surface the real error in development; show a friendly message in prod
      if (__DEV__) {
        console.error("VOICE_UPLOAD_ERROR (full)", {
          name: err?.name,
          message: err?.message,
          status: err?.status,
          body: err?.body,
        });
      }
      // Keep pendingAudio so Retry can reuse the same local file
      setAudioUploadFailed(true);
    } finally {
      setIsUploadingAudio(false);
    }
  }

  // ─── Audio playback ───────────────────────────────────────────────────────────
  //
  // Core fixes:
  // 1. setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }) before every play()
  //    → audio is audible even when the iPhone silent switch is on
  //    → audio is routed to speaker/headphones, not the earpiece
  // 2. URL is validated as remote HTTPS before loading
  // 3. Errors are logged and surfaced, not silently swallowed

  async function handlePlayBubble(msg: ChatMessage) {
    console.log("AUDIO_PLAY_PRESSED", msg.id);

    if (!msg.audioUrl) {
      console.error("AUDIO_PLAYBACK_ERROR", "audioUrl is null for message", msg.id);
      Alert.alert("Playback error", "This voice message has no audio file.");
      return;
    }

    const fullUrl = getFileUrl(msg.audioUrl);
    console.log("AUDIO_SOURCE_URL", fullUrl);

    if (!isRemoteUrl(fullUrl)) {
      console.error("AUDIO_PLAYBACK_ERROR", "Non-remote URL rejected:", fullUrl);
      Alert.alert(
        "Playback error",
        "The audio file is not yet available. Please try again in a moment."
      );
      return;
    }

    // Same message — toggle pause / resume
    if (activeAudio.messageId === msg.id) {
      if (activeAudio.isPlaying) {
        audioPlayer.pause();
      } else {
        try {
          // Re-configure audio mode in case it was left in recording mode
          await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
          audioPlayer.play();
        } catch (err) {
          console.error("AUDIO_PLAYBACK_ERROR", err);
          Alert.alert("Playback error", "Could not resume audio. Please try again.");
        }
      }
      return;
    }

    // Different message — load and play
    try {
      // CRITICAL: configure iOS audio session for playback before loading.
      // Without playsInSilentMode: true the audio is silent when the silent
      // switch is on.  Without allowsRecording: false the audio may be routed
      // to the earpiece instead of the speaker.
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });

      const headers = ownHeaders(fullUrl, accessToken);
      audioPlayer.replace(
        headers ? { uri: fullUrl, headers } : { uri: fullUrl }
      );

      setActiveAudio({
        messageId: msg.id,
        isPlaying: true,
        positionMs: 0,
        durationMs: msg.audioDurationMs ?? 0,
      });

      audioPlayer.play();
    } catch (err) {
      console.error("AUDIO_PLAYBACK_ERROR", err);
      Alert.alert("Playback error", "Could not play this voice message. Please try again.");
    }
  }

  // ─── Location ─────────────────────────────────────────────────────────────────

  function withTimeout<T>(p: Promise<T>, ms: number, code: string): Promise<T> {
    return Promise.race([
      p,
      new Promise<T>((_, rej) => setTimeout(() => rej(new Error(code)), ms)),
    ]);
  }

  async function tryReverseGeocode(coords: {
    latitude: number;
    longitude: number;
  }): Promise<string | null> {
    try {
      const results = await withTimeout(
        Location.reverseGeocodeAsync(coords),
        8000,
        "GEOCODE_TIMEOUT"
      );
      const place = results[0];
      if (place) {
        const parts = [place.name, place.street, place.city, place.region].filter(Boolean);
        if (parts.length > 0) return parts.slice(0, 2).join(", ");
      }
    } catch (_) {}
    return null;
  }

  async function handleChooseLocation() {
    setShowAttachSheet(false);
    cancelLocationRef.current = false;
    setLocationFetching(true);
    let coords: { latitude: number; longitude: number } | null = null;
    let isApproximate = false;
    try {
      const servicesEnabled = await withTimeout(
        Location.hasServicesEnabledAsync(),
        5000,
        "SERVICES_TIMEOUT"
      );
      if (!servicesEnabled) {
        if (isMountedRef.current && !cancelLocationRef.current)
          Alert.alert(
            "Location services are off",
            "Turn on Location Services in your device settings.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        return;
      }
      if (cancelLocationRef.current) return;

      let perm = await withTimeout(
        Location.getForegroundPermissionsAsync(),
        5000,
        "PERM_CHECK_TIMEOUT"
      );
      if (perm.status !== "granted")
        perm = await withTimeout(
          Location.requestForegroundPermissionsAsync(),
          30000,
          "PERM_REQUEST_TIMEOUT"
        );
      if (perm.status !== "granted") {
        if (isMountedRef.current && !cancelLocationRef.current)
          Alert.alert(
            "Location permission needed",
            "Allow Torchy to access your location so you can share it.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        return;
      }
      if (cancelLocationRef.current) return;

      try {
        const c = await withTimeout(
          Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 1500 }),
          5000,
          "CACHED_TIMEOUT"
        );
        if (c)
          coords = { latitude: c.coords.latitude, longitude: c.coords.longitude };
      } catch (_) {}
      if (cancelLocationRef.current) return;

      try {
        const fresh = await withTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          15000,
          "LOC_TIMEOUT"
        );
        if (!cancelLocationRef.current)
          coords = { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude };
      } catch {
        if (cancelLocationRef.current) return;
        if (coords) isApproximate = true;
        else {
          if (isMountedRef.current)
            Alert.alert(
              "Couldn't get location",
              "GPS may be slow indoors. Try again or cancel.",
              [
                { text: "Try Again", onPress: handleChooseLocation },
                { text: "Cancel", style: "cancel" },
              ]
            );
          return;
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
      if (isMountedRef.current)
        setPendingLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
          label,
        });
    } catch {
      if (isMountedRef.current && !cancelLocationRef.current)
        Alert.alert(
          "Location error",
          "Something went wrong. Please try again.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Retry", onPress: handleChooseLocation },
          ]
        );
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
        location: {
          latitude: pendingLocation.latitude,
          longitude: pendingLocation.longitude,
          label: pendingLocation.label,
        },
      });
      setMessages((prev) => [...prev, sent]);
      setPendingLocation(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 80);
    } catch {
      Alert.alert("Error", "Failed to send location. Please try again.");
    }
  }

  // ── Report / Block handlers ────────────────────────────────────────────────

  const REPORT_REASONS = [
    "Harassment or bullying",
    "Hate or discrimination",
    "Threats or violence",
    "Sexual or inappropriate content",
    "Spam or scam",
    "Illegal activity",
    "Other",
  ] as const;

  /** Unified report submit — handles both "Report Message" and "Report User". */
  async function handleSubmitReport() {
    if (!reportReason) return;
    const effectiveOtherUserId = otherPartyUserId ?? derivedOtherPartyUserId;
    if (!accessToken || !effectiveOtherUserId) return;
    dlog("REPORT_SUBMITTED", {
      reason: reportReason,
      isMessageReport: !!reportingMessage,
      messageId: reportingMessage?.id,
      otherUserId: effectiveOtherUserId,
    });
    setIsSubmittingReport(true);
    try {
      const api = buildApiClient(accessToken);
      await api.post("/reports", {
        reportedUserId: parseInt(effectiveOtherUserId, 10),
        reason: reportReason,
        details: reportDetails.trim() || undefined,
        ...(reportingMessage && { messageId: parseInt(reportingMessage.id, 10) }),
        ...(conversationId && { conversationId: parseInt(conversationId, 10) }),
      });
      setReportingMessage(null);
      setReportingUser(false);
      setReportReason(null);
      setReportDetails("");
      Alert.alert(
        "Report submitted",
        "Report submitted. Our moderation team will review it.",
        [
          { text: "OK" },
          { text: "Also block this user", style: "destructive", onPress: () => handleBlockUser() },
        ]
      );
    } catch {
      Alert.alert("Error", "Failed to submit report. Please try again.");
    } finally {
      setIsSubmittingReport(false);
    }
  }

  async function handleBlockUser() {
    const effectiveOtherUserId = otherPartyUserId ?? derivedOtherPartyUserId;
    if (!accessToken || !effectiveOtherUserId) return;
    dlog("BLOCK_USER_PRESSED", { otherUserId: effectiveOtherUserId });
    setIsBlocking(true);
    try {
      const api = buildApiClient(accessToken);
      await api.post("/blocks", {
        blockedUserId: parseInt(effectiveOtherUserId, 10),
        conversationId: conversationId ? parseInt(conversationId, 10) : undefined,
      });
      dlog("BLOCK_CREATED", { blockedUserId: effectiveOtherUserId });
      // Immediately remove the blocked user's messages from the UI
      setMessages((prev) => {
        const filtered = prev.filter((m) => m.senderId !== effectiveOtherUserId);
        dlog("BLOCK_ENFORCEMENT_RESULT", {
          removed: prev.length - filtered.length,
          remaining: filtered.length,
        });
        return filtered;
      });
      setBlockedThisUser(true);
      setShowUserMenu(false);
      Alert.alert(
        "User blocked",
        "You will no longer receive messages from this user and their content will be hidden.",
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch {
      Alert.alert("Error", "Failed to block user. Please try again.");
    } finally {
      setIsBlocking(false);
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────────

  /** Resolved other-party user ID — URL param takes priority, falls back to
   *  value derived from loaded messages so the ⋮ menu appears automatically. */
  const effectiveOtherPartyUserId = otherPartyUserId ?? derivedOtherPartyUserId;
  const title = otherPartyName ?? "Chat";
  const isRecordingActive = recorderState.isRecording;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.bottom}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={Colors.light.navy} />
          </Pressable>
          <View style={styles.headerCenter}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {title
                  .split(" ")
                  .map((w) => w[0])
                  .join("")
                  .toUpperCase()
                  .slice(0, 2)}
              </Text>
            </View>
            <View>
              <Text style={styles.headerName}>{title}</Text>
              <Text style={styles.headerSub}>
                {jobId ? `Job #${jobId}` : offerId ? `Offer #${offerId}` : "Chat"}
              </Text>
            </View>
          </View>
          {/* Three-dot menu: Report / Block */}
          {effectiveOtherPartyUserId ? (
            <Pressable
              onPress={() => setShowUserMenu(true)}
              style={[styles.backBtn, { opacity: isBlocking ? 0.5 : 1 }]}
              disabled={isBlocking}
            >
              <Feather name="more-vertical" size={20} color={Colors.light.navy} />
            </Pressable>
          ) : (
            <View style={{ width: 36 }} />
          )}
        </View>

        {/* Message list */}
        {isLoading ? (
          <View style={styles.centred}>
            <ActivityIndicator size="large" color={Colors.light.primary} />
          </View>
        ) : loadError ? (
          <View style={styles.emptyWrap}>
            <Feather name="wifi-off" size={40} color={Colors.light.mutedForeground} />
            <Text style={styles.emptyTitle}>Couldn't load messages</Text>
            <Text style={styles.emptyBody}>Check your connection and try again.</Text>
            <Pressable
              onPress={() => {
                if (accessToken) {
                  setLoadError(false);
                  setIsLoading(true);
                  fetchMessages(accessToken).finally(() => {
                    if (isMountedRef.current) setIsLoading(false);
                  });
                }
              }}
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
                activeAudio={activeAudio}
                onPlayAudio={handlePlayBubble}
                onLongPress={effectiveOtherPartyUserId ? (msg) => {
                    dlog("REPORT_MESSAGE_PRESSED", { messageId: msg.id });
                    setReportReason(null);
                    setReportDetails("");
                    setReportingMessage(msg);
                  } : undefined}
              />
            )}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: false })
            }
          />
        )}

        {/* Composer */}
        {isRecordingActive ? (
          <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
            <View style={styles.recIndicator}>
              <View style={styles.recDot} />
              <Text style={styles.recTimer}>
                {fmtDuration(recorderState.durationMillis)}
              </Text>
            </View>
            <Pressable
              onPress={() => handleStopRecording(true)}
              style={styles.recCancelBtn}
              accessibilityRole="button"
              accessibilityLabel="Cancel recording"
            >
              <Feather name="x" size={18} color={Colors.light.mutedForeground} />
              <Text style={styles.recCancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => handleStopRecording(false)}
              style={styles.recStopBtn}
              accessibilityRole="button"
              accessibilityLabel="Stop recording"
            >
              <Feather name="stop-circle" size={18} color="#fff" />
              <Text style={styles.recStopText}>Stop</Text>
            </Pressable>
          </View>
        ) : (
          <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
            <Pressable
              onPress={() => setShowAttachSheet(true)}
              disabled={nativePickerOpening}
              style={({ pressed }) => [
                styles.attachBtn,
                { opacity: pressed || nativePickerOpening ? 0.5 : 1 },
              ]}
            >
              {nativePickerOpening ? (
                <ActivityIndicator size="small" color={Colors.light.primary} />
              ) : (
                <Feather name="plus" size={20} color={Colors.light.primary} />
              )}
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
              <Pressable
                onPress={sendMessage}
                disabled={isSending}
                style={({ pressed }) => [
                  styles.sendBtn,
                  isSending && styles.sendBtnDisabled,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                {isSending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Feather name="send" size={18} color="#fff" />
                )}
              </Pressable>
            ) : (
              <Pressable
                onPress={handleVoiceMic}
                style={({ pressed }) => [styles.sendBtn, { opacity: pressed ? 0.8 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Record voice message"
              >
                <Feather name="mic" size={18} color="#fff" />
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* ─── Attachment sheet ─────────────────────────────────────────────────
           animationType="none" gives an instant visual dismiss.
           closeSheetBeforeNativeAction() then waits for InteractionManager
           + 150 ms so iOS has fully released the modal's UIViewController. */}
      <Modal
        visible={showAttachSheet}
        transparent
        animationType="none"
        onRequestClose={() => setShowAttachSheet(false)}
      >
        <Pressable
          style={styles.sheetOverlay}
          onPress={() => setShowAttachSheet(false)}
        >
          <Pressable
            style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}
            onPress={() => {}}
          >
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
            <Pressable
              style={[styles.sheetOption, styles.sheetCancel]}
              onPress={() => setShowAttachSheet(false)}
            >
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Getting location */}
      <Modal
        visible={locationFetching}
        transparent
        animationType="fade"
        onRequestClose={() => {
          cancelLocationRef.current = true;
          setLocationFetching(false);
        }}
      >
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.locFetchWrap}>
              <ActivityIndicator size="large" color={Colors.light.primary} />
              <Text style={styles.locFetchTitle}>Getting your location…</Text>
              <Text style={styles.locFetchBody}>This may take a moment indoors.</Text>
            </View>
            <Pressable
              style={[styles.pvBtn, styles.pvBtnCancel]}
              onPress={() => {
                cancelLocationRef.current = true;
                setLocationFetching(false);
              }}
            >
              <Text style={styles.pvBtnCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Image preview */}
      <Modal
        visible={pendingImage !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!isUploading) setPendingImage(null);
        }}
      >
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Send Photo?</Text>
            {pendingImage && (
              <Image
                source={{ uri: pendingImage.uri }}
                style={styles.pvImage}
                contentFit="contain"
              />
            )}
            {uploadFailed && (
              <Text style={styles.errText}>Upload failed. Please try again.</Text>
            )}
            {isUploading ? (
              <View style={styles.pvActions}>
                <ActivityIndicator size="small" color={Colors.light.primary} />
                <Text style={styles.uploadingText}>Uploading…</Text>
              </View>
            ) : (
              <View style={styles.pvActions}>
                <Pressable
                  style={[styles.pvBtn, styles.pvBtnCancel]}
                  onPress={() => {
                    setPendingImage(null);
                    setUploadFailed(false);
                  }}
                >
                  <Text style={styles.pvBtnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.pvBtn, styles.pvBtnSend]}
                  onPress={uploadAndSendImage}
                >
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.pvBtnSendText}>
                    {uploadFailed ? "Retry" : "Send"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Audio preview */}
      <Modal
        visible={pendingAudio !== null}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!isUploadingAudio) setPendingAudio(null);
        }}
      >
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Send Voice Message?</Text>
            <View style={styles.audioPendCard}>
              <View style={styles.audioPendIcon}>
                <Feather name="mic" size={32} color={Colors.light.primary} />
              </View>
              <Text style={styles.audioPendDur}>
                {pendingAudio ? fmtDuration(pendingAudio.durationMs) : "0:00"}
              </Text>
            </View>
            {audioUploadFailed && (
              <Text style={styles.errText}>Upload failed. Please try again.</Text>
            )}
            {isUploadingAudio ? (
              <View style={styles.pvActions}>
                <ActivityIndicator size="small" color={Colors.light.primary} />
                <Text style={styles.uploadingText}>Uploading…</Text>
              </View>
            ) : (
              <View style={styles.pvActions}>
                <Pressable
                  style={[styles.pvBtn, styles.pvBtnCancel]}
                  onPress={() => {
                    setPendingAudio(null);
                    setAudioUploadFailed(false);
                  }}
                >
                  <Text style={styles.pvBtnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.pvBtn, styles.pvBtnSend]}
                  onPress={uploadAndSendAudio}
                >
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.pvBtnSendText}>
                    {audioUploadFailed ? "Retry" : "Send"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Location confirm */}
      <Modal
        visible={pendingLocation !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPendingLocation(null)}
      >
        <View style={styles.pvOverlay}>
          <View style={[styles.pvSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.pvTitle}>Share Location?</Text>
            <View style={styles.locConfCard}>
              <View style={styles.locConfIcon}>
                <Feather name="map-pin" size={28} color={Colors.light.primary} />
              </View>
              <Text style={styles.locConfLabel}>{pendingLocation?.label}</Text>
              <Text style={styles.locConfBody}>
                You are about to share your current location with{" "}
                <Text style={{ fontFamily: "Inter_600SemiBold" }}>{title}</Text>.
              </Text>
              <Pressable
                onPress={() =>
                  pendingLocation &&
                  openMaps(
                    pendingLocation.latitude.toString(),
                    pendingLocation.longitude.toString(),
                    pendingLocation.label
                  )
                }
                style={styles.mapsPreviewBtn}
              >
                <Text style={styles.mapsPreviewText}>Preview in Maps</Text>
              </Pressable>
            </View>
            <View style={styles.pvActions}>
              <Pressable
                style={[styles.pvBtn, styles.pvBtnCancel]}
                onPress={() => setPendingLocation(null)}
              >
                <Text style={styles.pvBtnCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.pvBtn, styles.pvBtnSend]}
                onPress={doSendLocation}
              >
                <Feather name="map-pin" size={16} color="#fff" />
                <Text style={styles.pvBtnSendText}>Send</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Microphone explainer (HIG-compliant pre-permission screen)
           animationType="none": the native permission UIAlertController cannot
           present while a React Native Modal is in any animated transition. */}
      <Modal
        visible={showAudioExplainer}
        transparent
        animationType="none"
        onRequestClose={() => setShowAudioExplainer(false)}
      >
        <Pressable
          style={styles.explainerOverlay}
          onPress={() => setShowAudioExplainer(false)}
        >
          <Pressable style={styles.explainerCard} onPress={() => {}}>
            <View style={styles.explainerIconWrap}>
              <Feather name="mic" size={32} color={Colors.light.primary} />
            </View>
            <Text style={styles.explainerTitle}>Send a voice message</Text>
            <Text style={styles.explainerBody}>
              Torchy uses your microphone to record a voice message that you choose
              to send in this conversation.
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.explainerBtn,
                { opacity: pressed ? 0.85 : 1 },
              ]}
              onPress={handleExplainerContinue}
            >
              <Text style={styles.explainerBtnText}>Continue</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full-screen image viewer */}
      <Modal
        visible={viewingImageUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingImageUrl(null)}
      >
        <View style={styles.fsViewer}>
          <Pressable
            style={styles.fsClose}
            onPress={() => setViewingImageUrl(null)}
          >
            <Feather name="x" size={24} color="#fff" />
          </Pressable>
          {viewingImageUrl && (
            <Image
              source={{
                uri: viewingImageUrl,
                headers: ownHeaders(viewingImageUrl, accessToken) ?? {},
              }}
              style={styles.fsImage}
              contentFit="contain"
            />
          )}
        </View>
      </Modal>

      {/* ── User menu (Report / Block) ────────────────────────────────────── */}
      <Modal
        visible={showUserMenu}
        transparent
        animationType="none"
        onRequestClose={() => setShowUserMenu(false)}
      >
        <Pressable
          style={styles.menuOverlay}
          onPress={() => setShowUserMenu(false)}
        />
        <View style={styles.menuSheet}>
          <View style={styles.menuHandle} />
          <Text style={styles.menuTitle}>{title}</Text>
          <Pressable
            onPress={() => {
              setShowUserMenu(false);
              setReportReason(null);
              setReportDetails("");
              setReportingUser(true);
            }}
            style={({ pressed }) => [styles.menuAction, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Feather name="flag" size={18} color={Colors.light.navy} />
            <Text style={styles.menuActionText}>Report User</Text>
          </Pressable>
          <View style={styles.menuDivider} />
          <Pressable
            onPress={() => {
              Alert.alert(
                "Block User",
                `Block ${title}?\n\nYou will no longer receive messages from this user and their content will be hidden.`,
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Block", style: "destructive", onPress: handleBlockUser },
                ]
              );
            }}
            style={({ pressed }) => [styles.menuAction, { opacity: pressed ? 0.7 : 1 }]}
            disabled={isBlocking}
          >
            <Feather name="slash" size={18} color="#EF4444" />
            <Text style={[styles.menuActionText, { color: "#EF4444" }]}>Block User</Text>
          </Pressable>
        </View>
      </Modal>

      {/* ── Unified report sheet: Report Message (long-press) + Report User (⋮ menu) */}
      <Modal
        visible={reportingMessage !== null || reportingUser}
        transparent
        animationType="none"
        onRequestClose={() => {
          setReportingMessage(null);
          setReportingUser(false);
          setReportReason(null);
          setReportDetails("");
        }}
      >
        <Pressable
          style={styles.menuOverlay}
          onPress={() => {
            setReportingMessage(null);
            setReportingUser(false);
            setReportReason(null);
            setReportDetails("");
          }}
        />
        <View style={styles.menuSheet}>
          <View style={styles.menuHandle} />
          <Text style={styles.menuTitle}>
            {reportingMessage ? "Report this message?" : "Report User"}
          </Text>
          <Text style={styles.menuSub}>Select the reason that best applies:</Text>

          {/* Reason list — tap to select (does not submit immediately) */}
          {(["Harassment or bullying", "Hate or discrimination", "Threats or violence", "Sexual or inappropriate content", "Spam or scam", "Illegal activity", "Other"] as const).map((reason) => (
            <Pressable
              key={reason}
              onPress={() => setReportReason(reason)}
              style={({ pressed }) => [
                styles.menuAction,
                reportReason === reason && { backgroundColor: Colors.light.primary + "18" },
                { opacity: pressed ? 0.7 : 1 },
              ]}
              disabled={isSubmittingReport}
            >
              <Text style={styles.menuActionText}>{reason}</Text>
              {reportReason === reason && (
                <Feather name="check" size={16} color={Colors.light.primary} />
              )}
            </Pressable>
          ))}

          {/* Optional details */}
          <View style={styles.reportDetailsWrap}>
            <TextInput
              style={styles.reportDetailsInput}
              placeholder="Additional details (optional)"
              placeholderTextColor={Colors.light.mutedForeground}
              value={reportDetails}
              onChangeText={setReportDetails}
              multiline
              maxLength={500}
              editable={!isSubmittingReport}
            />
          </View>

          {/* Submit button — disabled until a reason is chosen */}
          <Pressable
            onPress={handleSubmitReport}
            disabled={!reportReason || isSubmittingReport}
            style={({ pressed }) => [
              styles.reportSubmitBtn,
              { opacity: (!reportReason || isSubmittingReport || pressed) ? 0.6 : 1 },
            ]}
          >
            {isSubmittingReport ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.reportSubmitText}>Submit Report</Text>
            )}
          </Pressable>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const C = Colors.light;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.background,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  headerCenter: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.primary + "20",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: C.primary,
  },
  headerName: { fontSize: 15, fontFamily: "Inter_700Bold", color: C.navy },
  headerSub: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },

  centred: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: C.navy,
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 11,
    marginTop: 4,
  },
  retryBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  messageList: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },

  bubbleWrap: { marginBottom: 10, maxWidth: "80%" },
  bwMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  bwTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleMine: {
    backgroundColor: C.primary,
    borderBottomRightRadius: 4,
  },
  bubbleTheirs: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderBottomLeftRadius: 4,
  },
  bubbleText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  bubbleTextMine: { color: "#fff" },
  bubbleTextTheirs: { color: C.navy },
  bubbleTime: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    marginTop: 3,
  },

  imgWrap: { borderRadius: 14, overflow: "hidden", position: "relative" },
  imgThumb: { width: 200, height: 150, borderRadius: 14 },
  imgIcon: {
    position: "absolute",
    bottom: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderRadius: 6,
    padding: 4,
  },

  locCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
    minWidth: 180,
    maxWidth: 240,
  },
  locCardMine: { backgroundColor: C.primary, borderColor: C.primary },
  locIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.primary + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  locLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.navy },
  locLabelMine: { color: "#fff" },
  openMaps: { fontSize: 11, fontFamily: "Inter_500Medium", color: C.primary },
  openMapsMine: { color: "rgba(255,255,255,0.8)" },

  // Audio bubble
  audioBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 18,
    minWidth: 190,
    maxWidth: 240,
  },
  abMine: { backgroundColor: C.primary, borderBottomRightRadius: 4 },
  abTheirs: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderBottomLeftRadius: 4,
  },
  audioPlayBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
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
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.background,
  },
  attachBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.primary + "44",
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 21,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.navy,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: C.primary,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  sendBtnDisabled: {
    backgroundColor: C.mutedForeground,
    shadowOpacity: 0,
    elevation: 0,
  },

  // Recording bar
  recIndicator: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#EF4444" },
  recTimer: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: C.navy },
  recCancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  recCancelText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.mutedForeground,
  },
  recStopBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: C.primary,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    height: 42,
  },
  recStopText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Attachment sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: C.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 20,
    gap: 4,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    alignSelf: "center",
    marginBottom: 8,
  },
  sheetTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: C.mutedForeground,
    marginBottom: 4,
  },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  sheetOptIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetOptText: { fontSize: 16, fontFamily: "Inter_500Medium", color: C.navy },
  sheetCancel: {
    borderBottomWidth: 0,
    justifyContent: "center",
    marginTop: 4,
  },
  sheetCancelText: {
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    color: C.mutedForeground,
    textAlign: "center",
    flex: 1,
  },

  // Preview sheets
  pvOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  pvSheet: {
    backgroundColor: C.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
    gap: 16,
  },
  pvTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: C.navy,
    textAlign: "center",
  },
  pvImage: {
    width: "100%",
    height: 280,
    borderRadius: 16,
    backgroundColor: C.card,
  },
  errText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#EF4444",
    textAlign: "center",
  },
  uploadingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },
  pvActions: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  pvBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  pvBtnCancel: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },
  pvBtnCancelText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.navy,
  },
  pvBtnSend: { backgroundColor: C.primary },
  pvBtnSendText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  // Audio pending preview
  audioPendCard: { alignItems: "center", gap: 12, paddingVertical: 16 },
  audioPendIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.primary + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  audioPendDur: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: C.navy,
  },

  // Location modals
  locFetchWrap: { alignItems: "center", gap: 12, paddingVertical: 20 },
  locFetchTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: C.navy,
    textAlign: "center",
  },
  locFetchBody: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
  },
  locConfCard: { alignItems: "center", gap: 10, paddingVertical: 8 },
  locConfIcon: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: C.primary + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  locConfLabel: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.navy,
    textAlign: "center",
  },
  locConfBody: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
    lineHeight: 20,
  },
  mapsPreviewBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  mapsPreviewText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.primary,
  },

  // Mic explainer modal
  explainerOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  explainerCard: {
    backgroundColor: C.background,
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    gap: 14,
    width: "100%",
    maxWidth: 360,
  },
  explainerIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.primary + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  explainerTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: C.navy,
    textAlign: "center",
  },
  explainerBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
  explainerBtn: {
    width: "100%",
    height: 52,
    borderRadius: 14,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  explainerBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },

  // Full-screen image viewer
  fsViewer: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  fsClose: {
    position: "absolute",
    top: 52,
    right: 20,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  fsImage: { width: "100%", height: "100%" },

  // ── Report / Block bottom-sheet modals ──────────────────────────────────
  menuOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  menuSheet: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    backgroundColor: C.card,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    paddingTop: 12, paddingBottom: 36,
    borderTopWidth: 1, borderTopColor: C.border,
  },
  menuHandle: {
    width: 40, height: 4, borderRadius: 2, backgroundColor: C.border,
    alignSelf: "center", marginBottom: 16,
  },
  menuTitle: {
    fontSize: 15, fontFamily: "Inter_700Bold", color: C.navy,
    paddingHorizontal: 20, marginBottom: 4,
  },
  menuSub: {
    fontSize: 13, fontFamily: "Inter_400Regular", color: C.mutedForeground,
    paddingHorizontal: 20, marginBottom: 8,
  },
  menuAction: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 20, paddingVertical: 14,
  },
  menuActionText: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium", color: C.navy },
  menuDivider: { height: 1, backgroundColor: C.border, marginVertical: 4 },

  // Report sheet extras
  reportDetailsWrap: {
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 4,
  },
  reportDetailsInput: {
    backgroundColor: C.input,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.navy,
    minHeight: 68,
    textAlignVertical: "top",
  },
  reportSubmitBtn: {
    marginHorizontal: 20,
    marginTop: 12,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    backgroundColor: C.primary,
  },
  reportSubmitText: {
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
