import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient, BASE_URL } from "@/lib/api";
import Colors from "@/constants/colors";

interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: "customer" | "business";
  type: "text" | "image" | "location";
  body: string | null;
  imageUrl: string | null;
  locationLat: string | null;
  locationLng: string | null;
  locationLabel: string | null;
  readAt: string | null;
  createdAt: string;
}

interface PendingImage {
  uri: string;
  mimeType?: string;
  fileName?: string;
  width?: number;
  height?: number;
}

interface PendingLocation {
  latitude: number;
  longitude: number;
  label: string;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getFileUrl(urlPath: string): string {
  return urlPath.startsWith("http") ? urlPath : `${BASE_URL}${urlPath}`;
}

/**
 * Only attach Authorization headers when the image URL is our own server.
 * Never forward the bearer token to an external domain — that would allow a
 * malicious sender to craft an external imageUrl and exfiltrate JWTs.
 */
function apiAuthHeaders(url: string, accessToken: string | null): Record<string, string> | undefined {
  if (!accessToken) return undefined;
  // Allow relative paths (/api/...) or same-origin absolute URLs
  if (url.startsWith("/") || url.startsWith(BASE_URL)) {
    return { Authorization: `Bearer ${accessToken}` };
  }
  return undefined;
}

function openMaps(lat: string, lng: string, label: string) {
  const encoded = encodeURIComponent(label || `${lat},${lng}`);
  const url =
    Platform.OS === "ios"
      ? `maps:?q=${encoded}&ll=${lat},${lng}`
      : `geo:${lat},${lng}?q=${lat},${lng}(${encoded})`;

  Linking.canOpenURL(url).then((supported) => {
    Linking.openURL(supported ? url : `https://maps.google.com/?q=${lat},${lng}`);
  });
}

function MessageBubble({
  msg,
  isMine,
  accessToken,
  onOpenImage,
}: {
  msg: ChatMessage;
  isMine: boolean;
  accessToken: string | null;
  onOpenImage: (url: string) => void;
}) {
  if (msg.type === "image" && msg.imageUrl) {
    const fullUrl = getFileUrl(msg.imageUrl);
    return (
      <View style={[styles.bubbleWrap, isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs]}>
        <Pressable
          onPress={() => onOpenImage(fullUrl)}
          style={({ pressed }) => [styles.imageThumbnailWrap, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Image
            source={{ uri: fullUrl, headers: apiAuthHeaders(fullUrl, accessToken) }}
            style={styles.imageThumbnail}
            contentFit="cover"
            transition={200}
          />
          <View style={styles.imageOverlayIcon}>
            <Feather name="maximize-2" size={14} color="#fff" />
          </View>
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
      <View style={[styles.bubbleWrap, isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs]}>
        <Pressable
          onPress={() => openMaps(msg.locationLat!, msg.locationLng!, msg.locationLabel ?? "")}
          style={({ pressed }) => [styles.locationCard, isMine && styles.locationCardMine, { opacity: pressed ? 0.9 : 1 }]}
        >
          <View style={styles.locationIconWrap}>
            <Feather name="map-pin" size={20} color={isMine ? "#fff" : Colors.light.primary} />
          </View>
          <View style={styles.locationContent}>
            <Text style={[styles.locationLabel, isMine && styles.locationLabelMine]} numberOfLines={2}>
              {msg.locationLabel || `${parseFloat(msg.locationLat).toFixed(4)}, ${parseFloat(msg.locationLng).toFixed(4)}`}
            </Text>
            <View style={styles.openMapsRow}>
              <Text style={[styles.openMapsText, isMine && styles.openMapsTextMine]}>Open in Maps</Text>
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
    <View style={[styles.bubbleWrap, isMine ? styles.bubbleWrapMine : styles.bubbleWrapTheirs]}>
      <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs]}>
        <Text style={[styles.bubbleText, isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs]}>
          {msg.body ?? ""}
        </Text>
      </View>
      <Text style={[styles.bubbleTime, isMine && { textAlign: "right" }]}>
        {formatTime(msg.createdAt)}
        {isMine && msg.readAt ? <Text style={{ color: Colors.light.primary }}> ✓</Text> : null}
      </Text>
    </View>
  );
}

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

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const loadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showAttachSheet, setShowAttachSheet] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [pendingLocation, setPendingLocation] = useState<PendingLocation | null>(null);
  const [locationFetching, setLocationFetching] = useState(false);
  const cancelLocationRef = useRef(false);
  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const isMountedRef = useRef(true);
  const [viewingImageUrl, setViewingImageUrl] = useState<string | null>(null);

  const flatListRef = useRef<FlatList>(null);
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const fetchMessages = useCallback(async (token: string) => {
    if (!messagesEndpoint) return;
    const api = buildApiClient(token);
    try {
      const data = await api.get<ChatMessage[]>(messagesEndpoint);
      setMessages(data);
    } catch (_) {}
  }, [messagesEndpoint]);

  useEffect(() => {
    if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
    if (!messagesEndpoint) {
      setIsLoading(false);
      setLoadError(false);
      return;
    }
    if (!accessToken) return;
    setIsLoading(true);
    setLoadError(false);

    loadTimeoutRef.current = setTimeout(() => {
      setIsLoading(false);
      setLoadError(true);
    }, 12000);

    fetchMessages(accessToken).finally(() => {
      if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
      setIsLoading(false);
    });

    const interval = setInterval(() => {
      if (accessTokenRef.current) fetchMessages(accessTokenRef.current);
    }, 5000);
    return () => {
      clearInterval(interval);
      if (loadTimeoutRef.current) clearTimeout(loadTimeoutRef.current);
    };
  }, [accessToken, messagesEndpoint, fetchMessages]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      locationSubscriptionRef.current?.remove();
      locationSubscriptionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: false }), 100);
    }
  }, [messages.length]);

  const sendMessage = useCallback(async () => {
    const text = inputText.trim();
    if (!text || !accessToken || !messagesEndpoint || isSending) return;

    setIsSending(true);
    setInputText("");
    const api = buildApiClient(accessToken);
    try {
      const sent = await api.post<ChatMessage>(messagesEndpoint, { type: "text", body: text });
      setMessages((prev) => [...prev, sent]);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (_) {
      setInputText(text);
    } finally {
      setIsSending(false);
    }
  }, [inputText, accessToken, jobId, isSending]);

  async function handlePickFromLibrary() {
    setShowAttachSheet(false);
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow photo library access to share images.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"] as any,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPendingImage({
        uri: asset.uri,
        mimeType: asset.mimeType ?? "image/jpeg",
        fileName: asset.fileName ?? "photo.jpg",
        width: asset.width,
        height: asset.height,
      });
    }
  }

  async function handleTakePhoto() {
    setShowAttachSheet(false);
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Allow camera access to take photos.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"] as any,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setPendingImage({
        uri: asset.uri,
        mimeType: asset.mimeType ?? "image/jpeg",
        fileName: asset.fileName ?? "photo.jpg",
        width: asset.width,
        height: asset.height,
      });
    }
  }

  // Wraps any promise with a hard timeout that rejects with a named error code.
  function withTimeout<T>(promise: Promise<T>, ms: number, code: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        const t = setTimeout(() => { clearTimeout(t); reject(new Error(code)); }, ms);
      }),
    ]);
  }

  // Reverse-geocode coords to a human label. Never throws — returns null on any failure.
  async function tryReverseGeocode(coords: { latitude: number; longitude: number }): Promise<string | null> {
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

  // Tries watchPositionAsync as a last resort, resolves on first fix, rejects on timeout.
  function getLocationViaWatch(timeoutMs: number): Promise<Location.LocationObject> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        locationSubscriptionRef.current?.remove();
        locationSubscriptionRef.current = null;
        reject(new Error("LOCATION_TIMEOUT"));
      }, timeoutMs);

      Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 1000, distanceInterval: 0 },
        (pos) => {
          clearTimeout(timer);
          locationSubscriptionRef.current?.remove();
          locationSubscriptionRef.current = null;
          resolve(pos);
        }
      )
        .then((sub) => { locationSubscriptionRef.current = sub; })
        .catch((err) => { clearTimeout(timer); reject(err); });
    });
  }

  async function handleChooseLocation() {
    setShowAttachSheet(false);
    cancelLocationRef.current = false;
    setLocationFetching(true);

    let coords: { latitude: number; longitude: number } | null = null;
    let isApproximate = false;

    try {
      // ── 1. Location services check ───────────────────────────────────────
      const servicesEnabled = await withTimeout(
        Location.hasServicesEnabledAsync(), 5000, "SERVICES_CHECK_TIMEOUT"
      );
      if (!servicesEnabled) {
        if (isMountedRef.current && !cancelLocationRef.current) {
          Alert.alert(
            "Location services are off",
            "Turn on Location Services in your device settings to share your location.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        }
        return;
      }
      if (cancelLocationRef.current) return;

      // ── 2. Permission check / request ────────────────────────────────────
      let perm = await withTimeout(
        Location.getForegroundPermissionsAsync(), 5000, "PERMISSION_CHECK_TIMEOUT"
      );
      if (perm.status !== "granted") {
        perm = await withTimeout(
          Location.requestForegroundPermissionsAsync(), 30000, "PERMISSION_REQUEST_TIMEOUT"
        );
      }
      if (perm.status !== "granted") {
        if (isMountedRef.current && !cancelLocationRef.current) {
          Alert.alert(
            "Location permission needed",
            "Allow Torchy to access your location so you can share it in chat.",
            [
              { text: "Cancel", style: "cancel" },
              { text: "Open Settings", onPress: () => Linking.openSettings() },
            ]
          );
        }
        return;
      }
      if (cancelLocationRef.current) return;

      // ── 3. Cached location (fast path, up to 5 min old) ─────────────────
      let cachedCoords: { latitude: number; longitude: number } | null = null;
      try {
        const cached = await withTimeout(
          Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 1500 }),
          5000, "CACHED_TIMEOUT"
        );
        if (cached) {
          cachedCoords = { latitude: cached.coords.latitude, longitude: cached.coords.longitude };
        }
      } catch (_) {}
      if (cancelLocationRef.current) return;

      // ── 4. Fresh balanced-accuracy fix (15 s hard limit) ─────────────────
      try {
        const fresh = await withTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          15000, "LOCATION_TIMEOUT"
        );
        if (!cancelLocationRef.current) {
          coords = { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude };
        }
      } catch {
        if (cancelLocationRef.current) return;

        // ── 5. Cached as immediate fallback ──────────────────────────────
        if (cachedCoords) {
          coords = cachedCoords;
          isApproximate = true;
        } else {
          // ── 6. watchPositionAsync as last resort (15 s) ──────────────
          try {
            const watched = await getLocationViaWatch(15000);
            if (!cancelLocationRef.current) {
              coords = { latitude: watched.coords.latitude, longitude: watched.coords.longitude };
            }
          } catch {
            if (cancelLocationRef.current) return;
            // ── All attempts failed — show fallback options ─────────────
            if (isMountedRef.current) {
              Alert.alert(
                "Couldn't get your current location",
                "GPS may be slow indoors. Try again or cancel.",
                [
                  { text: "Try Again", onPress: handleChooseLocation },
                  { text: "Cancel", style: "cancel" },
                ]
              );
            }
            return;
          }
        }
      }

      if (!coords || cancelLocationRef.current) return;

      // ── 7. Reverse geocode (non-blocking — failures use a safe fallback) ─
      let label = "Shared location";
      const geoLabel = await tryReverseGeocode(coords);
      if (!cancelLocationRef.current) {
        if (geoLabel) label = isApproximate ? `~${geoLabel}` : geoLabel;
        else if (isApproximate) label = "Recent location";
      }

      if (cancelLocationRef.current) return;

      // ── 8. Present confirmation sheet ───────────────────────────────────
      if (isMountedRef.current) {
        setPendingLocation({ latitude: coords.latitude, longitude: coords.longitude, label });
      }
    } catch {
      if (isMountedRef.current && !cancelLocationRef.current) {
        Alert.alert(
          "Location error",
          "Something went wrong. Please try again.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Retry", onPress: handleChooseLocation },
          ]
        );
      }
    } finally {
      // ALWAYS clears the loading modal — no code path can leave it stuck.
      if (isMountedRef.current) setLocationFetching(false);
    }
  }

  async function doUploadAndSend() {
    if (!pendingImage || !accessToken || !messagesEndpoint) return;
    setIsUploading(true);
    setUploadFailed(false);
    try {
      const api = buildApiClient(accessToken);
      const formData = new FormData();
      formData.append("file", {
        uri: pendingImage.uri,
        type: pendingImage.mimeType ?? "image/jpeg",
        name: pendingImage.fileName ?? "photo.jpg",
      } as any);
      const { url } = await api.uploadFile<{ url: string }>("/upload", formData);
      const sent = await api.post<ChatMessage>(messagesEndpoint, {
        type: "image",
        imageUrl: url,
      });
      setMessages((prev) => [...prev, sent]);
      setPendingImage(null);
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (_) {
      setUploadFailed(true);
    } finally {
      setIsUploading(false);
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
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (_) {
      Alert.alert("Error", "Failed to send location. Please try again.");
    }
  }

  const title = otherPartyName ?? "Chat";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={insets.bottom}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={Colors.light.navy} />
          </Pressable>
          <View style={styles.headerCenter}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {title.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2)}
              </Text>
            </View>
            <View>
              <Text style={styles.headerName}>{title}</Text>
              <Text style={styles.headerSub}>{jobId ? `Job #${jobId}` : offerId ? `Offer #${offerId}` : "Chat"}</Text>
            </View>
          </View>
          <View style={{ width: 36 }} />
        </View>

        {isLoading ? (
          <View style={styles.loading}>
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
                  fetchMessages(accessToken).finally(() => setIsLoading(false));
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
              />
            )}
            contentContainerStyle={styles.messageList}
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: false })
            }
          />
        )}

        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
          <Pressable
            onPress={() => setShowAttachSheet(true)}
            style={({ pressed }) => [styles.attachBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            {locationFetching ? (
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
          <Pressable
            onPress={sendMessage}
            disabled={!inputText.trim() || isSending}
            style={({ pressed }) => [
              styles.sendBtn,
              (!inputText.trim() || isSending) && styles.sendBtnDisabled,
              { opacity: pressed ? 0.8 : 1 },
            ]}
          >
            {isSending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Feather name="send" size={18} color="#fff" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Attachment Sheet */}
      <Modal
        visible={showAttachSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachSheet(false)}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => setShowAttachSheet(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>

            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Share</Text>
            <Pressable style={styles.sheetOption} onPress={handleTakePhoto}>
              <View style={[styles.sheetOptionIcon, { backgroundColor: "#FF5A1F18" }]}>
                <Feather name="camera" size={20} color={Colors.light.primary} />
              </View>
              <Text style={styles.sheetOptionText}>Take Photo</Text>
            </Pressable>
            <Pressable style={styles.sheetOption} onPress={handlePickFromLibrary}>
              <View style={[styles.sheetOptionIcon, { backgroundColor: "#246BFD18" }]}>
                <Feather name="image" size={20} color="#246BFD" />
              </View>
              <Text style={styles.sheetOptionText}>Choose from Library</Text>
            </Pressable>
            <Pressable style={styles.sheetOption} onPress={handleChooseLocation}>
              <View style={[styles.sheetOptionIcon, { backgroundColor: "#22C55E18" }]}>
                <Feather name="map-pin" size={20} color="#22C55E" />
              </View>
              <Text style={styles.sheetOptionText}>Send Location</Text>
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

      {/* Getting Location Modal */}
      <Modal
        visible={locationFetching}
        transparent
        animationType="fade"
        onRequestClose={() => { cancelLocationRef.current = true; setLocationFetching(false); }}
      >
        <View style={styles.previewOverlay}>
          <View style={[styles.previewSheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.locationFetchWrap}>
              <ActivityIndicator size="large" color={Colors.light.primary} />
              <Text style={styles.locationFetchTitle}>Getting your location…</Text>
              <Text style={styles.locationFetchBody}>This may take a moment indoors.</Text>
            </View>
            <Pressable
              style={[styles.previewBtn, styles.previewBtnCancel]}
              onPress={() => { cancelLocationRef.current = true; setLocationFetching(false); }}
            >
              <Text style={styles.previewBtnCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Image Preview Modal */}
      <Modal
        visible={pendingImage !== null}
        transparent
        animationType="slide"
        onRequestClose={() => { if (!isUploading) setPendingImage(null); }}
      >
        <View style={styles.previewOverlay}>
          <View style={[styles.previewSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.previewTitle}>Send Photo?</Text>
            {pendingImage && (
              <Image
                source={{ uri: pendingImage.uri }}
                style={styles.previewImage}
                contentFit="contain"
              />
            )}
            {uploadFailed && (
              <Text style={styles.uploadError}>Upload failed. Please try again.</Text>
            )}
            {isUploading ? (
              <View style={styles.previewActions}>
                <ActivityIndicator size="small" color={Colors.light.primary} />
                <Text style={styles.uploadingText}>Uploading…</Text>
              </View>
            ) : (
              <View style={styles.previewActions}>
                <Pressable
                  style={[styles.previewBtn, styles.previewBtnCancel]}
                  onPress={() => { setPendingImage(null); setUploadFailed(false); }}
                >
                  <Text style={styles.previewBtnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.previewBtn, styles.previewBtnSend]} onPress={doUploadAndSend}>
                  <Feather name="send" size={16} color="#fff" />
                  <Text style={styles.previewBtnSendText}>{uploadFailed ? "Retry" : "Send"}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Location Confirm Modal */}
      <Modal
        visible={pendingLocation !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setPendingLocation(null)}
      >
        <View style={styles.previewOverlay}>
          <View style={[styles.previewSheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.previewTitle}>Share Location?</Text>
            <View style={styles.locationConfirmCard}>
              <View style={styles.locationConfirmIcon}>
                <Feather name="map-pin" size={28} color={Colors.light.primary} />
              </View>
              <Text style={styles.locationConfirmLabel}>{pendingLocation?.label}</Text>
              <Text style={styles.locationConfirmBody}>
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
                style={styles.previewMapsBtn}
              >
                <Text style={styles.previewMapsBtnText}>Preview in Maps</Text>
              </Pressable>
            </View>
            <View style={styles.previewActions}>
              <Pressable
                style={[styles.previewBtn, styles.previewBtnCancel]}
                onPress={() => setPendingLocation(null)}
              >
                <Text style={styles.previewBtnCancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={[styles.previewBtn, styles.previewBtnSend]} onPress={doSendLocation}>
                <Feather name="map-pin" size={16} color="#fff" />
                <Text style={styles.previewBtnSendText}>Send</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Image Viewer */}
      <Modal
        visible={viewingImageUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setViewingImageUrl(null)}
      >
        <View style={styles.fullScreenViewer}>
          <Pressable style={styles.fullScreenClose} onPress={() => setViewingImageUrl(null)}>
            <Feather name="x" size={24} color="#fff" />
          </Pressable>
          {viewingImageUrl && (
            <Image
              source={{ uri: viewingImageUrl, headers: apiAuthHeaders(viewingImageUrl, accessToken) }}
              style={styles.fullScreenImage}
              contentFit="contain"
            />
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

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
    width: 36, height: 36, borderRadius: 10, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.border,
  },
  headerCenter: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  avatar: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: C.primary + "20",
    alignItems: "center", justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontFamily: "Inter_700Bold", color: C.primary },
  headerName: { fontSize: 15, fontFamily: "Inter_700Bold", color: C.navy },
  headerSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: C.mutedForeground },

  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  emptyBody: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center" },
  retryBtn: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.primary, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11, marginTop: 4 },
  retryBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: "#fff" },

  messageList: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },

  bubbleWrap: { marginBottom: 10, maxWidth: "80%" },
  bubbleWrapMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  bubbleWrapTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18 },
  bubbleMine: { backgroundColor: C.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  bubbleTextMine: { color: "#fff" },
  bubbleTextTheirs: { color: C.navy },
  bubbleTime: { fontSize: 10, fontFamily: "Inter_400Regular", color: C.mutedForeground, marginTop: 3 },

  imageThumbnailWrap: { borderRadius: 14, overflow: "hidden", position: "relative" },
  imageThumbnail: { width: 200, height: 150, borderRadius: 14 },
  imageOverlayIcon: {
    position: "absolute", bottom: 8, right: 8,
    backgroundColor: "rgba(0,0,0,0.5)", borderRadius: 6, padding: 4,
  },

  locationCard: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border,
    padding: 12, minWidth: 180, maxWidth: 240,
  },
  locationCardMine: { backgroundColor: C.primary, borderColor: C.primary },
  locationIconWrap: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: C.primary + "18",
    alignItems: "center", justifyContent: "center",
  },
  locationContent: { flex: 1, gap: 2 },
  locationLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.navy },
  locationLabelMine: { color: "#fff" },
  openMapsRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  openMapsText: { fontSize: 11, fontFamily: "Inter_500Medium", color: C.primary },
  openMapsTextMine: { color: "rgba(255,255,255,0.8)" },

  inputBar: {
    flexDirection: "row", alignItems: "flex-end", gap: 8,
    paddingHorizontal: 12, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.background,
  },
  attachBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: C.card,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: C.primary + "44",
  },
  input: {
    flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: C.card,
    borderWidth: 1, borderColor: C.border, borderRadius: 21,
    paddingHorizontal: 16, paddingVertical: 10,
    fontSize: 14, fontFamily: "Inter_400Regular", color: C.navy,
  },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: C.primary,
    alignItems: "center", justifyContent: "center",
    shadowColor: C.primary, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  sendBtnDisabled: { backgroundColor: C.mutedForeground, shadowOpacity: 0, elevation: 0 },

  sheetOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: 12, paddingHorizontal: 20, gap: 4,
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: -4 },
  },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: C.border, alignSelf: "center", marginBottom: 8 },
  sheetTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.mutedForeground, marginBottom: 4 },
  sheetOption: {
    flexDirection: "row", alignItems: "center", gap: 14,
    paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  sheetOptionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  sheetOptionText: { fontSize: 16, fontFamily: "Inter_500Medium", color: C.navy },
  sheetCancel: { borderBottomWidth: 0, justifyContent: "center", marginTop: 4 },
  sheetCancelText: { fontSize: 16, fontFamily: "Inter_500Medium", color: C.mutedForeground, textAlign: "center", flex: 1 },

  previewOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  previewSheet: {
    backgroundColor: C.background, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: 20, paddingHorizontal: 20, gap: 16,
  },
  previewTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  previewImage: { width: "100%", height: 280, borderRadius: 16, backgroundColor: C.card },
  uploadError: { fontSize: 13, fontFamily: "Inter_400Regular", color: "#EF4444", textAlign: "center" },
  uploadingText: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.mutedForeground },
  previewActions: { flexDirection: "row", gap: 12, alignItems: "center", justifyContent: "center" },
  previewBtn: {
    flex: 1, height: 48, borderRadius: 14, alignItems: "center", justifyContent: "center",
    flexDirection: "row", gap: 8,
  },
  previewBtnCancel: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  previewBtnCancelText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.navy },
  previewBtnSend: { backgroundColor: C.primary },
  previewBtnSendText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#fff" },

  locationFetchWrap: { alignItems: "center", gap: 12, paddingVertical: 20 },
  locationFetchTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: C.navy, textAlign: "center" },
  locationFetchBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center" },

  locationConfirmCard: { alignItems: "center", gap: 10, paddingVertical: 8 },
  locationConfirmIcon: {
    width: 60, height: 60, borderRadius: 16, backgroundColor: C.primary + "18",
    alignItems: "center", justifyContent: "center",
  },
  locationConfirmLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.navy, textAlign: "center" },
  locationConfirmBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: C.mutedForeground, textAlign: "center", lineHeight: 20 },
  previewMapsBtn: { paddingVertical: 6, paddingHorizontal: 14 },
  previewMapsBtnText: { fontSize: 13, fontFamily: "Inter_500Medium", color: C.primary },

  fullScreenViewer: { flex: 1, backgroundColor: "#000", justifyContent: "center", alignItems: "center" },
  fullScreenClose: {
    position: "absolute", top: 52, right: 20, zIndex: 10,
    width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center", justifyContent: "center",
  },
  fullScreenImage: { width: "100%", height: "100%" },
});
