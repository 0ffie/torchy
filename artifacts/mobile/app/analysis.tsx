import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTorchy } from "@/context/TorchyContext";
import { ProgressStep } from "@/components/feedback/ProgressStep";
import Colors from "@/constants/colors";

const STEPS = [
  "Understanding your problem",
  "Identifying the service",
  "Checking urgency",
  "Finding nearby businesses",
  "Sending your request",
];

export default function AnalysisScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests } = useTorchy();

  const [step, setStep] = useState(0);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const ring1 = useRef(new Animated.Value(0.8)).current;
  const ring2 = useRef(new Animated.Value(0.6)).current;

  const navigateToOffers = () => {
    router.replace({ pathname: "/offers", params: { requestId: requestId ?? "" } });
  };

  useEffect(() => {
    // Pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    ).start();
    // Expanding rings
    Animated.loop(
      Animated.sequence([
        Animated.timing(ring1, { toValue: 1.3, duration: 1200, useNativeDriver: true }),
        Animated.timing(ring1, { toValue: 0.8, duration: 0, useNativeDriver: true }),
      ])
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.delay(400),
        Animated.timing(ring2, { toValue: 1.4, duration: 1200, useNativeDriver: true }),
        Animated.timing(ring2, { toValue: 0.6, duration: 0, useNativeDriver: true }),
      ])
    ).start();

    // Advance steps
    let current = 0;
    const advance = () => {
      if (current < STEPS.length) {
        setStep(current);
        current++;
        const delay = current === STEPS.length ? 600 : 700;
        setTimeout(advance, delay);
      } else {
        setTimeout(navigateToOffers, 800);
      }
    };
    setTimeout(advance, 300);
  }, []);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]}>
      {/* Logo with pulse */}
      <View style={styles.logoSection}>
        <Animated.View style={[styles.ring2, { transform: [{ scale: ring2 }] }]} />
        <Animated.View style={[styles.ring1, { transform: [{ scale: ring1 }] }]} />
        <Animated.View style={[styles.logoCircle, { transform: [{ scale: pulseAnim }] }]}>
          <Feather name="zap" size={32} color="#fff" />
        </Animated.View>
      </View>

      <Text style={styles.title}>Analyzing your request…</Text>
      <Text style={styles.subtitle}>This usually takes a few seconds</Text>

      {/* Steps */}
      <View style={styles.stepsCard}>
        {STEPS.map((label, i) => (
          <ProgressStep
            key={i}
            index={i}
            label={label}
            done={i < step}
            active={i === step}
          />
        ))}
      </View>

      {/* Tip */}
      <View style={styles.tipCard}>
        <Feather name="camera" size={16} color={Colors.light.primary} />
        <Text style={styles.tipText}>
          <Text style={styles.tipBold}>Tip: </Text>
          Add a photo to receive more accurate offers.
        </Text>
      </View>

      {/* Skip */}
      <Pressable
        onPress={navigateToOffers}
        style={({ pressed }) => [styles.skipBtn, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={styles.skipText}>View Matches Now</Text>
        <Feather name="arrow-right" size={16} color={Colors.light.primary} />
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
    width: 160,
    height: 160,
    marginBottom: 28,
  },
  ring1: {
    position: "absolute",
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: Colors.light.primary + "30",
  },
  ring2: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
    borderColor: Colors.light.primary + "18",
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginBottom: 32,
  },
  stepsCard: {
    width: "100%",
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 2,
    marginBottom: 20,
  },
  tipCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.light.primary + "10",
    borderRadius: 12,
    padding: 14,
    width: "100%",
    marginBottom: "auto",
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
    marginTop: 32,
    paddingVertical: 12,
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
