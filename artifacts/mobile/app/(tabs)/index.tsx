import React, { useEffect, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import { useProfile } from "@/context/ProfileContext";
import { useNotifications } from "@/context/NotificationContext";
import { useI18n } from "@/context/I18nContext";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import Colors from "@/constants/colors";

const LOGO = require("@/assets/images/torchy-logo.jpeg");

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { sendRequest, isAnalyzing } = useTorchy();
  const { profile } = useProfile();
  const { unreadCount } = useNotifications();
  const { t, language } = useI18n();
  const [inputText, setInputText] = useState("");
  const [showMicModal, setShowMicModal] = useState(false);
  const [showExpoGoModal, setShowExpoGoModal] = useState(false);
  const [micPermissionAsked, setMicPermissionAsked] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("torchy_mic_permission_asked").then((val) => {
      if (val === "true") setMicPermissionAsked(true);
    });
  }, []);
  const pulseAnim = React.useRef(new Animated.Value(1)).current;

  const topPad = Platform.OS === "web" ? 60 : insets.top;

  const handleSubmit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAnalyzing) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const rid = await sendRequest(trimmed);
    setInputText("");
    router.push({ pathname: "/analysis", params: { requestId: rid ?? "" } });
  };

  const { state: micState, start: startMic, stop: stopMic } = useSpeechRecognition({
    language,
    onResult: (text) => {
      setInputText((prev) => (prev.trim() ? prev + " " + text : text));
    },
    onError: (code) => {
      const msgMap: Record<string, string> = {
        "not-allowed": t.home.micPermissionDenied,
        "service-not-allowed": t.home.micPermissionDenied,
        "no-speech": t.home.micTimeout,
        "network": t.common.error,
        "audio-capture": t.home.micUnavailable,
        "unavailable": t.home.micUnavailable,
      };
      const msg = msgMap[code] ?? t.home.micError;
      const isDenied = code === "not-allowed" || code === "service-not-allowed";
      Alert.alert(t.home.micPermissionTitle, msg, [
        { text: t.common.close, style: "cancel" },
        ...(isDenied ? [{ text: t.home.micOpenSettings, onPress: () => Linking.openSettings() }] : []),
      ]);
    },
  });

  // Pulse animation while listening
  React.useEffect(() => {
    if (micState === "listening") {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.22,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 500,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    } else {
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }).start();
      return undefined;
    }
  }, [micState, pulseAnim]);

  const isMicActive = micState === "listening" || micState === "requesting";
  const micIcon =
    micState === "processing" ? "loader" :
    micState === "done" ? "check" :
    micState === "error" ? "x-circle" :
    "mic";
  const micColor =
    micState === "done" ? "#22c55e" :
    micState === "error" ? "#ef4444" :
    isMicActive ? Colors.light.primary :
    Colors.light.mutedForeground;
  const micBg =
    micState === "done" ? "#22c55e18" :
    micState === "error" ? "#ef444418" :
    isMicActive ? Colors.light.primary + "18" :
    Colors.light.input;
  const micLabelText =
    micState === "listening" ? t.home.micListening :
    micState === "requesting" ? t.home.micStop :
    micState === "processing" ? t.home.micProcessing :
    micState === "done" ? t.common.done :
    micState === "error" ? t.common.error :
    null;

  const greeting = profile.firstName
    ? t.home.greetingName(profile.firstName)
    : t.home.greeting;

  return (
    <>
    <ScrollView
      style={[styles.container, { backgroundColor: Colors.light.background }]}
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 12 }]}>
        <View style={styles.logoRow}>
          <View style={styles.logoWrap}>
            <Image source={LOGO} style={styles.logoImg} resizeMode="contain" />
          </View>
          <Text style={styles.greeting}>{greeting}</Text>
        </View>
        <Pressable
          style={styles.bellBtn}
          onPress={() => router.push("/notifications")}
        >
          <Feather name="bell" size={20} color={Colors.light.navy} />
          {unreadCount > 0 && <View style={styles.bellBadge} />}
        </Pressable>
      </View>

      {/* Headline */}
      <View style={styles.headlineSection}>
        <Text style={styles.headline}>{t.home.headline}</Text>
        <Text style={styles.headlineSub}>{t.home.headlineSub}</Text>
      </View>

      {/* AI request card */}
      <View style={styles.requestCard}>
        <TextInput
          style={styles.requestInput}
          value={inputText}
          onChangeText={setInputText}
          placeholder={
            micState === "listening"
              ? t.home.micListening
              : micState === "processing"
              ? t.home.micProcessing
              : t.home.placeholder
          }
          placeholderTextColor={
            isMicActive ? Colors.light.primary : Colors.light.mutedForeground
          }
          multiline
          maxLength={500}
          onSubmitEditing={() => handleSubmit(inputText)}
        />
        <View style={styles.inputFooter}>
          {inputText.trim() ? (
            <Pressable
              onPress={() => handleSubmit(inputText)}
              disabled={isAnalyzing}
              style={[styles.sendBtn, { backgroundColor: Colors.light.primary }]}
            >
              {isAnalyzing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Feather name="arrow-up" size={16} color="#fff" />
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={async () => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (micState === "expo-go") {
                  setShowExpoGoModal(true);
                } else if (isMicActive) {
                  stopMic();
                } else if (!micPermissionAsked) {
                  setShowMicModal(true);
                } else {
                  startMic();
                }
              }}
              style={[styles.micBtnWrap, micState === "expo-go" && { opacity: 0.5 }]}
            >
              <Animated.View
                style={[
                  styles.micBtn,
                  { backgroundColor: micBg, transform: [{ scale: pulseAnim }] },
                ]}
              >
                <Feather
                  name={micIcon}
                  size={18}
                  color={micColor}
                />
              </Animated.View>
              {micLabelText ? (
                <Text style={styles.micLabel}>{micLabelText}</Text>
              ) : null}
            </Pressable>
          )}
        </View>
      </View>

      {/* Try these examples */}
      <View style={styles.examplesSection}>
        <Text style={styles.examplesLabel}>{t.home.examplesLabel}</Text>
        <View style={styles.examplesList}>
          {t.home.chips.map((chip, i) => (
            <Pressable
              key={i}
              onPress={() => handleSubmit(chip.text)}
              style={({ pressed }) => [
                styles.exampleChip,
                { opacity: pressed ? 0.78 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
              ]}
            >
              <Text style={styles.exampleIcon}>{chip.emoji}</Text>
              <Text style={styles.exampleText}>{chip.text}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>

    <Modal
      visible={showMicModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowMicModal(false)}
    >
      <Pressable
        style={styles.modalOverlay}
        onPress={() => setShowMicModal(false)}
      >
        <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
          <View style={styles.modalMicIcon}>
            <Feather name="mic" size={32} color={Colors.light.primary} />
          </View>
          <Text style={styles.modalTitle}>{t.home.micPermissionTitle}</Text>
          <Text style={styles.modalBody}>{t.home.micPermissionBody}</Text>
          <Pressable
            style={({ pressed }) => [styles.modalAllowBtn, { opacity: pressed ? 0.85 : 1 }]}
            onPress={async () => {
              setShowMicModal(false);
              await AsyncStorage.setItem("torchy_mic_permission_asked", "true");
              setMicPermissionAsked(true);
              startMic();
            }}
          >
            <Text style={styles.modalAllowText}>{t.home.micPermissionAllow}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.modalDenyBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={async () => {
              setShowMicModal(false);
              await AsyncStorage.setItem("torchy_mic_permission_asked", "true");
              setMicPermissionAsked(true);
            }}
          >
            <Text style={styles.modalDenyText}>{t.home.micPermissionDeny}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>

    {/* Expo Go — voice input limitation modal */}
    <Modal
      visible={showExpoGoModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowExpoGoModal(false)}
    >
      <Pressable
        style={styles.modalOverlay}
        onPress={() => setShowExpoGoModal(false)}
      >
        <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
          <View style={styles.modalMicIcon}>
            <Feather name="mic-off" size={32} color={Colors.light.mutedForeground} />
          </View>
          <Text style={styles.modalTitle}>Voice input unavailable in Expo Go</Text>
          <Text style={styles.modalBody}>
            Voice input requires the Torchy development build. You can type your request for now.
          </Text>
          <Pressable
            style={({ pressed }) => [styles.modalAllowBtn, { opacity: pressed ? 0.85 : 1 }]}
            onPress={() => setShowExpoGoModal(false)}
          >
            <Text style={styles.modalAllowText}>Continue Typing</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 4,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#fff",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  logoImg: {
    width: 32,
    height: 32,
  },
  greeting: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
    position: "relative",
  },
  bellBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.light.primary,
    borderWidth: 1.5,
    borderColor: Colors.light.card,
  },
  headlineSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 10,
  },
  headline: {
    fontSize: 32,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  headlineSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    lineHeight: 22,
  },
  requestCard: {
    marginHorizontal: 20,
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    shadowColor: Colors.light.navy,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  requestInput: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 72,
    maxHeight: 130,
    lineHeight: 23,
  },
  inputFooter: {
    alignItems: "flex-end",
    marginTop: 8,
  },
  micBtnWrap: {
    alignItems: "center",
    gap: 4,
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  micLabel: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    color: Colors.light.primary,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  examplesSection: {
    marginTop: 28,
    paddingHorizontal: 20,
    gap: 14,
  },
  examplesLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
  examplesList: {
    alignItems: "flex-start" as const,
    gap: 8,
  },
  exampleChip: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    alignSelf: "flex-start" as const,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#ECEEF3",
    shadowColor: "#0B132B",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  exampleIcon: {
    fontSize: 15,
    marginRight: 8,
  },
  exampleText: {
    color: "#0B132B",
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    padding: 24,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 28,
    alignItems: "center" as const,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 10,
    width: "100%" as const,
  },
  modalMicIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.light.primary + "18",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center" as const,
  },
  modalBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center" as const,
    lineHeight: 22,
    marginBottom: 4,
  },
  modalAllowBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingHorizontal: 32,
    paddingVertical: 14,
    alignItems: "center" as const,
    width: "100%" as const,
    marginTop: 4,
    shadowColor: Colors.light.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  modalAllowText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  modalDenyBtn: {
    paddingVertical: 12,
    alignItems: "center" as const,
    width: "100%" as const,
  },
  modalDenyText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
});
