import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTorchy } from "@/context/TorchyContext";
import { useI18n } from "@/context/I18nContext";
import Colors from "@/constants/colors";

const LOGO = require("@/assets/images/torchy-logo.jpeg");

export default function AnalysisScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests } = useTorchy();
  const { t, isRTL: rtl } = useI18n();

  const liveRequest = requests.find((r) => r.id === requestId);

  const STEPS = [
    {
      label: t.analysis.steps.identifying,
      sub: liveRequest?.serviceType ?? "",
    },
    {
      label: t.analysis.steps.checkingUrgency,
      sub: liveRequest
        ? (t.analysis.urgency[liveRequest.urgency as keyof typeof t.analysis.urgency] ?? liveRequest.urgency)
        : "",
    },
    { label: t.analysis.steps.findingMatches, sub: t.analysis.nearYou },
    { label: t.analysis.steps.sending, sub: "" },
  ];

  const [step, setStep] = useState(-1);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const ring1 = useRef(new Animated.Value(0.85)).current;
  const ring2 = useRef(new Animated.Value(0.7)).current;
  const ring3 = useRef(new Animated.Value(0.55)).current;

  const navigateToOffers = () => {
    router.replace({ pathname: "/offers", params: { requestId: requestId ?? "" } });
  };

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.05, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    ).start();

    const animRing = (anim: Animated.Value, delay: number) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1.4, duration: 1400, useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0.6, duration: 0, useNativeDriver: true }),
        ])
      ).start();
    };
    animRing(ring1, 0);
    animRing(ring2, 450);
    animRing(ring3, 900);

    let current = 0;
    const advance = () => {
      setStep(current);
      current++;
      if (current < STEPS.length) {
        setTimeout(advance, 900);
      } else {
        setTimeout(navigateToOffers, 1200);
      }
    };
    setTimeout(advance, 400);
  }, []);

  return (
    <View
      style={[
        styles.container,
        { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
      ]}
    >
      {/* Logo with animated rings */}
      <View style={styles.logoSection}>
        <Animated.View style={[styles.ring3, { transform: [{ scale: ring3 }] }]} />
        <Animated.View style={[styles.ring2, { transform: [{ scale: ring2 }] }]} />
        <Animated.View style={[styles.ring1, { transform: [{ scale: ring1 }] }]} />
        <Animated.View style={[styles.logoCircle, { transform: [{ scale: pulseAnim }] }]}>
          <Image source={LOGO} style={styles.logoImg} resizeMode="contain" />
        </Animated.View>
      </View>

      <Text style={styles.title}>{t.analysis.title}</Text>

      {/* Steps */}
      <View style={styles.stepsCard}>
        {STEPS.map((s, i) => {
          const isDone = i < step;
          const isActive = i === step;
          return (
            <View key={i} style={[styles.stepRow, i < STEPS.length - 1 && styles.stepBorder]}>
              <View style={styles.stepIconWrap}>
                {isDone ? (
                  <View style={styles.checkCircle}>
                    <Feather name="check" size={12} color="#fff" />
                  </View>
                ) : isActive ? (
                  <View style={styles.activeCircle}>
                    <Animated.View style={styles.activeDot} />
                  </View>
                ) : (
                  <View style={styles.pendingCircle} />
                )}
              </View>
              <View style={styles.stepContent}>
                <Text
                  style={[
                    styles.stepLabel,
                    isDone && styles.stepLabelDone,
                    isActive && styles.stepLabelActive,
                  ]}
                >
                  {s.label}
                </Text>
                {isDone && s.sub ? (
                  <Text style={styles.stepSub}>{s.sub}</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {/* Tip */}
      <View style={styles.tipCard}>
        <Feather name="camera" size={16} color={Colors.light.primary} />
        <Text style={styles.tipText}>
          <Text style={styles.tipBold}>{t.analysis.tip}</Text>
          {t.analysis.tipBody}
        </Text>
      </View>

      <Pressable
        onPress={navigateToOffers}
        style={({ pressed }) => [styles.skipBtn, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={styles.skipText}>{t.analysis.viewMatches}</Text>
        <Feather
          name="arrow-right"
          size={15}
          color={Colors.light.primary}
          style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    alignItems: "center",
    paddingHorizontal: 24,
  },
  logoSection: {
    alignItems: "center",
    justifyContent: "center",
    width: 180,
    height: 180,
    marginBottom: 24,
  },
  ring1: {
    position: "absolute",
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 1.5,
    borderColor: Colors.light.navy + "20",
  },
  ring2: {
    position: "absolute",
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 1.5,
    borderColor: Colors.light.navy + "12",
  },
  ring3: {
    position: "absolute",
    width: 168,
    height: 168,
    borderRadius: 84,
    borderWidth: 1,
    borderColor: Colors.light.navy + "07",
  },
  logoCircle: {
    width: 88,
    height: 88,
    borderRadius: 22,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 10,
    overflow: "hidden",
  },
  logoImg: {
    width: 88,
    height: 88,
  },
  title: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
    marginBottom: 28,
  },
  stepsCard: {
    width: "100%",
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
    marginBottom: 20,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 14,
  },
  stepBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  stepIconWrap: {
    marginTop: 2,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.light.success,
    alignItems: "center",
    justifyContent: "center",
  },
  activeCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.light.primary,
  },
  pendingCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.light.border,
  },
  stepContent: {
    flex: 1,
    gap: 3,
  },
  stepLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
  stepLabelDone: {
    color: Colors.light.navy,
  },
  stepLabelActive: {
    color: Colors.light.navy,
    fontFamily: "Inter_600SemiBold",
  },
  stepSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  tipCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.light.primary + "0F",
    borderRadius: 14,
    padding: 14,
    width: "100%",
    marginBottom: "auto" as any,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    lineHeight: 20,
  },
  tipBold: {
    fontFamily: "Inter_600SemiBold",
  },
  skipBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 28,
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 100,
    borderWidth: 1.5,
    borderColor: Colors.light.primary,
  },
  skipText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
  },
});
