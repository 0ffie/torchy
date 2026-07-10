import React, { useRef, useState } from "react";
import {
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Colors from "@/constants/colors";

const LOGO = require("@/assets/images/torchy-logo.jpeg");

const { width } = Dimensions.get("window");
export const ONBOARDING_KEY = "torchy_onboarded_v1";

const SLIDES = [
  {
    icon: "message-circle",
    color: Colors.light.primary,
    bg: "#FFF0EB",
    headline: "Describe what you need",
    body: "Tell Torchy what happened in your own words. No forms, no categories — just talk.",
  },
  {
    icon: "radio",
    color: Colors.light.blue,
    bg: "#EEF4FF",
    headline: "Receive offers quickly",
    body: "Nearby trusted businesses compete to help you. You'll receive multiple offers in seconds.",
  },
  {
    icon: "check-circle",
    color: Colors.light.success,
    bg: "#F0FDF4",
    headline: "Choose the best one",
    body: "Compare price, rating, and arrival time before accepting. No pressure, no hidden fees.",
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const complete = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, "true");
    router.replace("/(tabs)");
  };

  const next = () => {
    if (currentIndex < SLIDES.length - 1) {
      const nextIndex = currentIndex + 1;
      scrollRef.current?.scrollTo({ x: nextIndex * width, animated: true });
      setCurrentIndex(nextIndex);
    } else {
      complete();
    }
  };

  const isLast = currentIndex === SLIDES.length - 1;

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
      {/* Brand header */}
      <View style={styles.brandRow}>
        <View style={styles.brandLogoWrap}>
          <Image source={LOGO} style={styles.brandLogo} resizeMode="contain" />
        </View>
        <Text style={styles.brandName}>Torchy</Text>
      </View>

      {/* Skip */}
      {!isLast && (
        <Pressable onPress={complete} style={styles.skipBtn}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      )}

      {/* Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
      >
        {SLIDES.map((slide, i) => (
          <View key={i} style={[styles.slide, { width }]}>
            <View style={[styles.illustrationWrap, { backgroundColor: slide.bg }]}>
              <View style={[styles.iconCircle, { backgroundColor: slide.color + "20" }]}>
                <Feather name={slide.icon as any} size={52} color={slide.color} />
              </View>
              {/* Decorative rings */}
              <View style={[styles.ring, { borderColor: slide.color + "18", width: 180, height: 180 }]} />
              <View style={[styles.ring, { borderColor: slide.color + "10", width: 240, height: 240 }]} />
            </View>

            <View style={styles.textBlock}>
              <Text style={styles.headline}>{slide.headline}</Text>
              <Text style={styles.body}>{slide.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Dots */}
      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              { backgroundColor: i === currentIndex ? Colors.light.primary : Colors.light.border, width: i === currentIndex ? 24 : 8 },
            ]}
          />
        ))}
      </View>

      {/* CTA */}
      <View style={styles.footer}>
        <Pressable
          onPress={next}
          style={({ pressed }) => [styles.btn, { opacity: pressed ? 0.88 : 1 }]}
        >
          <Text style={styles.btnText}>{isLast ? "Get Started" : "Continue"}</Text>
          <Feather name="arrow-right" size={18} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 4,
  },
  brandLogoWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#fff",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  brandLogo: {
    width: 36,
    height: 36,
  },
  brandName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  skipBtn: {
    position: "absolute",
    top: 60,
    right: 24,
    zIndex: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
  scroll: {
    flex: 1,
  },
  slide: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 32,
  },
  illustrationWrap: {
    width: "100%",
    height: 300,
    borderRadius: 28,
    marginTop: 70,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 40,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  ring: {
    position: "absolute",
    borderRadius: 9999,
    borderWidth: 1.5,
  },
  textBlock: {
    gap: 12,
    alignItems: "center",
  },
  headline: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
    lineHeight: 32,
  },
  body: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 280,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginVertical: 32,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.light.border,
  },
  footer: {
    paddingHorizontal: 24,
  },
  btn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 16,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
